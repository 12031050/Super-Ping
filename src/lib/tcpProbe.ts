/**
 * fetch 端口探测（Web 平台降级路径）
 * Web 无法使用原生 TCP socket，通过 fetch + 超时竞争模拟探测
 */

const PROBE_TIMEOUT = 2000;
const ONLINE_THRESHOLD = 1400;

/**
 * 探测单个端口
 * - 快速错误(RST) → 返回 RTT(ms)，设备在线
 * - 超时          → 返回 null，设备离线
 */
export function probePort(ip: string, port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const controller = new AbortController();

    const timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, PROBE_TIMEOUT);

    fetch(`http://${ip}:${port}`, {
      method: 'HEAD',
      signal: controller.signal,
      // @ts-ignore
      mode: 'no-cors',
      cache: 'no-store',
    })
      .then(() => {
        clearTimeout(timer);
        resolve(Date.now() - start);
      })
      .catch(() => {
        clearTimeout(timer);
        const elapsed = Date.now() - start;
        resolve(elapsed < ONLINE_THRESHOLD ? elapsed : null);
      });
  });
}
