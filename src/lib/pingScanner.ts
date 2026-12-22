/**
 * 网络扫描工具 - 主机发现逻辑
 *
 * 精度原理（Android / iOS）：
 * ─ 主探测：ICMP ping（/system/bin/ping），能发现在线但不开任何端口的设备
 * ─ 补充：扫描结束后读 ARP 缓存，覆盖极少数 ICMP 被丢弃但有 MAC 的设备
 * ─ Web 降级：无 ICMP 能力时退回 TCP 端口探测
 *
 * 平台路由：
 * ─ Android / iOS → icmpProbe.native.ts + arpScanner.native.ts + tcpProbe.native.ts
 * ─ Web           → icmpProbe.ts + arpScanner.ts + tcpProbe.ts
 * Metro 打包器自动按平台选取对应文件，无需手动判断
 */

import { getArpEntries } from './arpScanner';
import { hasIcmp, pingBatch as icmpPingBatch } from './icmpProbe';
import { probePort } from './tcpProbe';

export type PingStatus = 'idle' | 'scanning' | 'online' | 'slow' | 'offline' | 'timeout';

export interface HostResult {
  index: number;
  ip: string;
  mac: string;
  latency: number | null;
  status: PingStatus;
  /** 在线判定来源：ICMP 回包 / TCP 端口 / ARP 缓存 */
  source?: 'icmp' | 'port' | 'arp';
}

export function getStatusColor(status: PingStatus): string {
  switch (status) {
    case 'online':   return '#32D74B';
    case 'slow':     return '#FFD60A';
    case 'offline':  return '#8E8E93';
    case 'timeout':  return '#C7C7CC';
    case 'scanning': return '#165DFF';
    default:         return '#E5E6EB';
  }
}

export function getStatusLabel(result: HostResult): string {
  if (result.status === 'idle') return '未扫描';
  if (result.status === 'scanning') return '扫描中...';
  if (result.status === 'timeout') return '无响应';
  if (result.source === 'arp') return 'ARP 在线';
  if (result.latency !== null) return `${result.latency}ms`;
  return '超时';
}

/** 默认探测端口（仅 Web 降级路径使用，原生走 ICMP） */
export const DEFAULT_PORTS = [80, 443, 22, 8080, 8443, 8888];

/**
 * 对单个 IP 探测延迟。
 * 原生：走 ICMP ping；Web：退回多端口 TCP 探测，任一端口通即算在线。
 */
export async function pingIP(ip: string, customPorts?: number[]): Promise<number | null> {
  if (hasIcmp()) {
    const batch = await icmpPingBatch([ip], 1500);
    const hit = batch[0];
    return hit?.online ? Math.max(1, Math.round(hit.latency)) : null;
  }

  // Web 降级：多端口 TCP 探测
  const ports = customPorts && customPorts.length > 0 ? customPorts : DEFAULT_PORTS;
  return new Promise((resolve) => {
    let resolved = false;
    let pending = ports.length;

    for (const port of ports) {
      probePort(ip, port).then((latency) => {
        pending--;
        if (!resolved) {
          if (latency !== null) {
            resolved = true;
            resolve(latency);
          } else if (pending === 0) {
            resolve(null);
          }
        }
      });
    }
  });
}

export function initResults(ipPrefix: string): HostResult[] {
  return Array.from({ length: 256 }, (_, i) => ({
    index: i,
    ip: `${ipPrefix}.${i}`,
    mac: '--',
    latency: null,
    status: 'idle' as PingStatus,
  }));
}

export function latencyToStatus(latency: number | null): PingStatus {
  if (latency === null) return 'timeout';
  if (latency < 50) return 'online';
  if (latency <= 150) return 'slow';
  return 'offline';
}

/** 单批 ICMP 探测的 IP 数量：16 个一批，256 个分 16 批刷新，动画细腻 */
const ICMP_BATCH = 16;
/** 单个 ping 超时（ms） */
const ICMP_TIMEOUT = 1500;

/**
 * 并行扫描 .0 → .255。
 * 原生路径：分批 ICMP 探测，每批完成即刷新一次网格（保留扫描动画）。
 * Web 路径：多 worker 并发 TCP 端口探测。
 * 扫描结束后用 ARP 缓存补齐极少数 ICMP 丢包但有 MAC 的主机。
 */
export async function scanSubnet(
  ipPrefix: string,
  concurrency = 8,
  onUpdate: (result: HostResult) => void,
  signal: AbortSignal,
  _customPorts?: number[],
): Promise<void> {
  const respondedIndexes = new Set<number>();
  // 记录每个 IP 最近一次推送的结果，供 ARP 补齐 MAC 时保留延迟/状态
  const latestResults: (HostResult | undefined)[] = new Array(256);
  const emit = (result: HostResult) => {
    latestResults[result.index] = result;
    onUpdate(result);
  };

  // 读邻居表补 MAC。邻居条目会老化（约 15-60s），所以每批 ping 后都调一次，
  // 而不是等全部扫完再读，避免在线设备的 MAC 已被内核清除。
  const applyArpMac = async () => {
    try {
      const arpEntries = await getArpEntries();
      const prefix = `${ipPrefix}.`;
      for (const entry of arpEntries) {
        if (!entry.ip?.startsWith(prefix)) continue;
        const index = Number(entry.ip.slice(prefix.length));
        if (!Number.isInteger(index) || index < 0 || index > 255) continue;
        if (!entry.mac || entry.mac === '00:00:00:00:00:00') continue;
        const prev = latestResults[index];
        // 只补本网段、且已有结果的主机；未扫到的不凭空标在线
        if (!prev) continue;
        if (prev.mac === entry.mac) continue;
        emit({
          index,
          ip: entry.ip,
          mac: entry.mac,
          latency: prev.latency,
          status: prev.status,
          source: prev.source,
        });
      }
    } catch {
      // ARP 读取失败不影响主扫描
    }
  };

  if (hasIcmp()) {
    // ── 原生 ICMP 主路径 ──────────────────────────────────
    for (let base = 0; base < 256; base += ICMP_BATCH) {
      if (signal.aborted) return;
      const indexes = Array.from(
        { length: Math.min(ICMP_BATCH, 256 - base) },
        (_, k) => base + k,
      );
      const ips = indexes.map((i) => `${ipPrefix}.${i}`);
      indexes.forEach((i, k) => {
        emit({ index: i, ip: ips[k], mac: '--', latency: null, status: 'scanning' });
      });

      const results = await icmpPingBatch(ips, ICMP_TIMEOUT);
      if (signal.aborted) return;

      results.forEach((hit, k) => {
        const index = indexes[k];
        const latency = hit.online ? Math.max(1, Math.round(hit.latency)) : null;
        if (latency !== null) respondedIndexes.add(index);
        emit({
          index,
          ip: hit.ip || ips[k],
          mac: '--',
          latency,
          status: latencyToStatus(latency),
          source: latency !== null ? 'icmp' : undefined,
        });
      });
      // 趁邻居表条目新鲜，立刻补一次 MAC
      await applyArpMac();
    }
  } else {
    // ── Web 降级：TCP 端口并发探测 ────────────────────────
    const queue = Array.from({ length: 256 }, (_, i) => i);
    const worker = async () => {
      while (queue.length > 0) {
        if (signal.aborted) break;
        const index = queue.shift();
        if (index === undefined) break;
        const ip = `${ipPrefix}.${index}`;
        emit({ index, ip, mac: '--', latency: null, status: 'scanning' });
        const latency = await pingIP(ip, _customPorts);
        if (signal.aborted) break;
        if (latency !== null) respondedIndexes.add(index);
        emit({
          index,
          ip,
          mac: '--',
          latency,
          status: latencyToStatus(latency),
          source: latency !== null ? 'port' : undefined,
        });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
    if (signal.aborted) return;
  }

  // Web 降级路径结束后补一次 MAC（原生路径已在每批内补过）
  if (!hasIcmp()) {
    await applyArpMac();
  }
}
