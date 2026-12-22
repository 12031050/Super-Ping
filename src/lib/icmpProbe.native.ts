/**
 * ICMP Ping 探测 - Android / iOS 原生路径
 * 通过原生模块执行 /system/bin/ping，无需 root，能发现不开端口的在线设备。
 */
import { NativeModules } from 'react-native';

export interface IcmpResult {
  ip: string;
  /** 往返延迟（ms），无回包时为 0 */
  latency: number;
  /** 是否收到 ICMP 回包 */
  online: boolean;
}

type IcmpBridge = {
  pingBatch?: (ips: string[], timeoutMs: number) => Promise<IcmpResult[]>;
  pingOnce?: (ip: string, timeoutMs: number) => Promise<IcmpResult>;
};

const bridge = (NativeModules as unknown as Record<string, IcmpBridge>).IcmpPing;

/** 是否具备原生 ICMP 能力 */
export function hasIcmp(): boolean {
  return Boolean(bridge?.pingBatch && bridge?.pingOnce);
}

/**
 * 批量 ICMP 探测。原生层并发执行，返回与入参等长的结果数组。
 * 桥接不可用时返回全离线，交由上层 ARP 兜底。
 */
export async function pingBatch(ips: string[], timeoutMs = 1500): Promise<IcmpResult[]> {
  if (!bridge?.pingBatch) return ips.map((ip) => ({ ip, latency: 0, online: false }));
  try {
    const result = await bridge.pingBatch(ips, timeoutMs);
    return Array.isArray(result) ? result : ips.map((ip) => ({ ip, latency: 0, online: false }));
  } catch {
    return ips.map((ip) => ({ ip, latency: 0, online: false }));
  }
}

/** 单主机 ICMP 探测 */
export async function pingOnce(ip: string, timeoutMs = 1500): Promise<IcmpResult | null> {
  if (!bridge?.pingOnce) return null;
  try {
    return await bridge.pingOnce(ip, timeoutMs);
  } catch {
    return null;
  }
}
