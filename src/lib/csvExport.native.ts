/**
 * CSV 导出 - Android 原生路径
 *
 * 通过原生模块把 CSV 写入手机「下载」目录（MediaStore，无需存储权限）。
 * 返回保存路径供 UI 弹窗提示用户。
 */
import { NativeModules } from 'react-native';

type CsvExportBridge = {
  writeCsv?: (content: string, fileName: string) => Promise<{
    success: boolean;
    path: string;
    bytes: number;
  }>;
};

const bridge: CsvExportBridge | undefined = NativeModules.CsvExport;

/** 把 CSV 文本写入下载目录，返回展示路径 */
export async function exportCsvFile(
  content: string,
  fileName: string,
): Promise<{ success: boolean; path: string }> {
  if (!bridge?.writeCsv) {
    return { success: false, path: '' };
  }
  try {
    const result = await bridge.writeCsv(content, fileName);
    return { success: Boolean(result?.success), path: result?.path ?? '' };
  } catch (e) {
    console.error('[csvExport] writeCsv failed:', e);
    return { success: false, path: '' };
  }
}
