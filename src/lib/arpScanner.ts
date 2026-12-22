/**
 * ARP 缓存读取 - Web / 非 Android 降级实现
 * 原生 Android 路径见 arpScanner.native.ts
 */
export interface ArpEntry {
  ip: string;
  mac: string;
  flags?: string;
  iface?: string;
}

/** 非 Android 平台没有 /proc/net/arp，直接返回空列表 */
export async function getArpEntries(): Promise<ArpEntry[]> {
  return [];
}

/** 与原生保持一致的四态定义 */
export type ShizukuState = 'notInstalled' | 'notRunning' | 'needPermission' | 'ready';

export interface ShizukuStatus {
  state: ShizukuState;
  uid: number;
}

/** Web 平台无 Shizuku */
export async function getShizukuState(): Promise<ShizukuStatus> {
  return { state: 'notInstalled', uid: -1 };
}

/** Web 平台无 Shizuku */
export async function requestShizukuPermission(): Promise<boolean> {
  return false;
}

/** Web 平台无 Shizuku */
export async function openShizukuApp(): Promise<boolean> {
  return false;
}

/** Web 平台无 Shizuku */
export async function openDeveloperOptions(): Promise<boolean> {
  return false;
}

/** Web 平台读不到本机网卡 MAC */
export async function getLocalMac(): Promise<string> {
  return '';
}
