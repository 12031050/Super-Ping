/**
 * TCP Socket 端口探测（Android / iOS 原生路径）
 * 使用 react-native-tcp-socket 建立真实 TCP 连接
 */
import TcpSocket from 'react-native-tcp-socket';

/** 每个端口的 TCP 连接超时（ms） */
const PROBE_TIMEOUT = 1200;
/** RST 快速返回阈值：局域网内 RST < 此值视为设备在线 */
const ONLINE_THRESHOLD = 1000;

/** 明确表示「主机存在但端口不可用」的错误 */
const HOST_ALIVE_ERROR = /ECONNREFUSED|connection refused|ECONNRESET|connection reset|EPIPE|software caused connection abort/i;
/** 明确表示「主机不可达」的错误，不能算在线 */
const HOST_UNREACHABLE_ERROR = /unreachable|no route|network is down|timeout|timed out|ENETUNREACH|EHOSTUNREACH/i;

/**
 * 探测单个端口
 * - connect / RST(快速error)  → 返回 RTT(ms)，设备在线
 * - timeout / 慢速error       → 返回 null，设备离线
 */
export function probePort(ip: string, port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let socket: ReturnType<typeof TcpSocket.createConnection> | null = null;

    const done = (result: number | null) => {
      if (settled) return;
      settled = true;
      if (fallbackTimer !== null) clearTimeout(fallbackTimer);
      try { socket?.destroy(); } catch { /* ignore */ }
      resolve(result);
    };

    socket = TcpSocket.createConnection(
      { host: ip, port, connectTimeout: PROBE_TIMEOUT },
      () => done(Math.max(1, Date.now() - start)),
    );
    socket.setTimeout(PROBE_TIMEOUT);

    socket.on('connect', () => done(Math.max(1, Date.now() - start)));

    socket.on('error', (err: unknown) => {
      const elapsed = Date.now() - start;
      const message = err instanceof Error ? err.message : String(err ?? '');
      const alive =
        HOST_ALIVE_ERROR.test(message) ||
        (!HOST_UNREACHABLE_ERROR.test(message) && elapsed <= ONLINE_THRESHOLD);
      done(alive ? Math.max(1, elapsed) : null);
    });

    socket.on('timeout', () => done(null));

    // 安全兜底：防止事件未触发时永久挂起
    fallbackTimer = setTimeout(() => done(null), PROBE_TIMEOUT + 200);
  });
}
