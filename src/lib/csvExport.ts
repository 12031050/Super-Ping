/**
 * CSV 导出 - Web 降级路径
 *
 * 浏览器环境用 Blob + <a download> 触发下载。
 * 原生平台会自动改用 csvExport.native.ts。
 */
export async function exportCsvFile(
  content: string,
  fileName: string,
): Promise<{ success: boolean; path: string }> {
  if (typeof document === 'undefined') {
    return { success: false, path: '' };
  }
  try {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { success: true, path: fileName };
  } catch (e) {
    console.error('[csvExport] web download failed:', e);
    return { success: false, path: '' };
  }
}
