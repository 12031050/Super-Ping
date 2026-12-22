/**
 * 耗时格式化 - 毫秒转紧凑文案
 */

/**
 * 毫秒格式化为紧凑耗时文案
 * <1s 显示 ms；<1min 显示秒（含一位小数）；超过 1 分钟显示「X分Y秒」
 */
export function formatElapsed(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min > 0) return `${min}分${sec}秒`;
  return `${sec}.${Math.floor((ms % 1000) / 100)}s`;
}
