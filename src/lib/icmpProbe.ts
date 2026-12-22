/**
 * ICMP Ping 探测 - Web / 非原生降级
 * 浏览器无法发原始 ICMP 包，统一返回不可用，上层会退回 TCP 端口探测。
 */
export interface IcmpResult {
  ip: string;
  latency: number;
  online: boolean;
}

export function hasIcmp(): boolean {
  return false;
}

export async function pingBatch(ips: string[], _timeoutMs = 1500): Promise<IcmpResult[]> {
  return ips.map((ip) => ({ ip, latency: 0, online: false }));
}

export async function pingOnce(_ip: string, _timeoutMs = 1500): Promise<IcmpResult | null> {
  return null;
}
