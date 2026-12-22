/**
 * 单 PING 扫描器 - 对单个 IP 循环探测，实时输出延迟序列
 *
 * 与群 PING（pingScanner.scanSubnet）的区别：
 * ─ 群 PING：顺序扫完 .0~.255 一次性出结果，耗时数分钟
 * ─ 单 PING：对同一 IP 每 1 秒探测一次，持续运行，产出延迟走势
 *
 * 端口策略与群 PING 一致：6 端口并行，任一端口率先返回即确认在线
 */

import { DEFAULT_PORTS, pingIP } from './pingScanner';

export { DEFAULT_PORTS };

/** 探测间隔（ms） */
export const PROBE_INTERVAL = 1000;
/** 曲线保留点数（60 点 = 1 分钟） */
export const MAX_POINTS = 60;

/** 单次探测样本：latency 为 null 表示丢包 */
export interface ProbeSample {
  /** 采样时刻的 Unix 毫秒时间戳 */
  timestamp: number;
  /** 往返延迟（ms），null 表示该次无响应 */
  latency: number | null;
}

export interface SinglePingStats {
  /** 最近一次有效延迟，无数据时为 null */
  current: number | null;
  /** 平均延迟（仅统计成功样本），无数据时为 null */
  average: number | null;
  /** 最小延迟，无数据时为 null */
  min: number | null;
  /** 最大延迟，无数据时为 null */
  max: number | null;
  /** 丢包率（0~100），无样本时为 0 */
  lossRate: number;
  /** 已发出的探测次数 */
  sent: number;
  /** 成功返回的次数 */
  received: number;
  /** 丢失的次数 */
  lost: number;
}

export const EMPTY_STATS: SinglePingStats = {
  current: null,
  average: null,
  min: null,
  max: null,
  lossRate: 0,
  sent: 0,
  received: 0,
  lost: 0,
};

/** 累计计数（不受 60 点滚动窗口影响，从本次探测开始一直累加） */
export interface CumulativeCounters {
  sent: number;
  received: number;
  lost: number;
}

/**
 * 计算最近窗口内的统计值
 * @param samples 采样序列（可含 null 表示丢包）
 * @param cumulative 累计计数；传入时 sent/received/lost 用累计值（计数卡用），
 *                   不传则退回窗口内计数（兼容旧调用）
 */
export function computeStats(
  samples: ProbeSample[],
  cumulative?: CumulativeCounters,
): SinglePingStats {
  if (samples.length === 0) {
    return { ...EMPTY_STATS, ...(cumulative ?? {}) };
  }

  let received = 0;
  let lost = 0;
  let sum = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = 0;
  let current: number | null = null;

  for (const sample of samples) {
    if (sample.latency === null) {
      lost++;
      continue;
    }
    received++;
    sum += sample.latency;
    if (sample.latency < min) min = sample.latency;
    if (sample.latency > max) max = sample.latency;
    current = sample.latency;
  }

  return {
    current,
    average: received > 0 ? Math.round((sum / received) * 10) / 10 : null,
    min: received > 0 ? min : null,
    max: received > 0 ? max : null,
    lossRate: Math.round((lost / samples.length) * 1000) / 10,
    // 计数卡显示累计值（传入时），否则退回窗口计数
    sent: cumulative ? cumulative.sent : samples.length,
    received: cumulative ? cumulative.received : received,
    lost: cumulative ? cumulative.lost : lost,
  };
}

/**
 * 单 PING 主循环 - 每秒探测一次，直到 signal 被 abort
 *
 * @param ip          目标 IP
 * @param onSample    每次采样后的回调（携带最新窗口与统计）
 * @param signal      取消信号
 * @param customPorts 探测端口，留空使用默认 6 端口
 */
export async function runSinglePing(
  ip: string,
  onSample: (samples: ProbeSample[], stats: SinglePingStats) => void,
  signal: AbortSignal,
  customPorts?: number[],
): Promise<void> {
  const samples: ProbeSample[] = [];
  // 累计计数：与滚动窗口解耦，从本次探测开始一直累加，不被窗口裁剪影响
  const total = { sent: 0, received: 0, lost: 0 };

  // 立即先跑一次，避免用户等满 1 秒才看到首个结果
  while (!signal.aborted) {
    const timestamp = Date.now();
    const latency = await pingIP(ip, customPorts);
    if (signal.aborted) break;

    samples.push({ timestamp, latency });
    total.sent += 1;
    if (latency === null) total.lost += 1;
    else total.received += 1;

    // 滚动窗口：只保留最近 MAX_POINTS 个样本（仅影响曲线与窗口统计）
    if (samples.length > MAX_POINTS) {
      samples.splice(0, samples.length - MAX_POINTS);
    }

    onSample([...samples], computeStats(samples, total));

    // 等待下一个间隔（扣除探测耗时，保证节奏稳定）
    const elapsed = Date.now() - timestamp;
    const wait = Math.max(0, PROBE_INTERVAL - elapsed);
    await delay(wait, signal);
  }
}

/** 可被 abort 打断的延时 */
function delay(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** 延迟稳定性判定：用于界面上的「稳定 / 波动 / 抖动」标签 */
export type Stability = 'idle' | 'stable' | 'fluctuating' | 'jittery';

export function getStability(stats: SinglePingStats): Stability {
  if (stats.received < 5) return 'idle';
  // received >= 5 时 min/max 必有有效值
  const min = stats.min ?? 0;
  const max = stats.max ?? 0;
  const spread = max - min;
  if (spread <= 10) return 'stable';
  if (spread <= 30) return 'fluctuating';
  return 'jittery';
}

export const STABILITY_LABEL: Record<Stability, string> = {
  idle: '采样中',
  stable: '稳定',
  fluctuating: '波动',
  jittery: '抖动',
};

export const STABILITY_COLOR: Record<Stability, string> = {
  idle: '#8E8E93',
  stable: '#32D74B',
  fluctuating: '#FFD60A',
  jittery: '#FF3B30',
};
