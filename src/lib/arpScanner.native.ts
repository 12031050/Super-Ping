/**
 * ARP 缓存读取 - Android 原生路径
 *
 * 通过 Shizuku（shell 身份）读取邻居表，补齐在线设备的 MAC。
 * Android 10+ 普通 app 读 /proc/net/arp 会 EACCES，必须借助 Shizuku。
 */
import { NativeModules } from 'react-native';
import type { ArpEntry } from './arpScanner';

/**
 * Shizuku 状态细分：
 * - notInstalled: 手机没装 Shizuku Manager
 * - notRunning:   装了但服务没启动（binder 不通）
 * - needPermission: 服务在跑但没给本 app 授权
 * - ready:         可用
 */
export type ShizukuState = 'notInstalled' | 'notRunning' | 'needPermission' | 'ready';

export interface ShizukuStatus {
  state: ShizukuState;
  uid: number;
}

type ArpScannerBridge = {
  getArpEntries?: () => Promise<ArpEntry[]>;
  getShizukuState?: () => Promise<ShizukuStatus>;
  requestShizukuPermission?: () => Promise<boolean>;
  openShizukuApp?: () => Promise<boolean>;
  openDeveloperOptions?: () => Promise<boolean>;
  getLocalMac?: () => Promise<string>;
};

const bridge = (NativeModules as unknown as Record<string, ArpScannerBridge>).ArpScanner;

export async function getArpEntries(): Promise<ArpEntry[]> {
  if (!bridge?.getArpEntries) return [];
  try {
    const entries = await bridge.getArpEntries();
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
}

/** 查询 Shizuku 授权状态 */
export async function getShizukuState(): Promise<ShizukuStatus> {
  if (!bridge?.getShizukuState) return { state: 'notInstalled', uid: -1 };
  try {
    const s = await bridge.getShizukuState();
    return s ?? { state: 'notInstalled', uid: -1 };
  } catch {
    return { state: 'notInstalled', uid: -1 };
  }
}

/** 请求 Shizuku 授权（会弹系统框） */
export async function requestShizukuPermission(): Promise<boolean> {
  if (!bridge?.requestShizukuPermission) return false;
  try {
    return Boolean(await bridge.requestShizukuPermission());
  } catch {
    return false;
  }
}

/** 打开 Shizuku Manager（未安装时返回 false） */
export async function openShizukuApp(): Promise<boolean> {
  if (!bridge?.openShizukuApp) return false;
  try {
    return Boolean(await bridge.openShizukuApp());
  } catch {
    return false;
  }
}

/** 打开系统开发者选项（无线调试从这里进） */
export async function openDeveloperOptions(): Promise<boolean> {
  if (!bridge?.openDeveloperOptions) return false;
  try {
    return Boolean(await bridge.openDeveloperOptions());
  } catch {
    return false;
  }
}

/** 读取本机 wlan0 真实 MAC（走 Shizuku shell），读不到返回空字符串 */
export async function getLocalMac(): Promise<string> {
  if (!bridge?.getLocalMac) return '';
  try {
    const mac = await bridge.getLocalMac();
    return typeof mac === 'string' ? mac : '';
  } catch {
    return '';
  }
}
