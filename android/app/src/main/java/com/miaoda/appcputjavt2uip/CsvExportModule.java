package com.miaoda.appcputjavt2uip;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.Arguments;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 把扫描结果 CSV 写入手机「下载」目录。
 *
 * Android 10+（API 29+）用 MediaStore.Downloads，无需任何存储权限；
 * 老系统降级到公共 Download 目录直接写文件。
 * 返回给 JS 的是文件的展示路径，用于弹窗提示用户去哪找。
 */
public class CsvExportModule extends ReactContextBaseJavaModule {
  private static final String TAG = "CsvExport";

  public CsvExportModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "CsvExport";
  }

  /**
   * 写 CSV 到下载目录。
   * @param content CSV 文本（UTF-8，JS 侧已带 BOM）
   * @param fileName 文件名，如 超级PING_172.21.50_20261209_135200.csv
   */
  @ReactMethod
  public void writeCsv(String content, String fileName, Promise promise) {
    try {
      byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
      String savedPath;

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ContentResolver resolver = getReactApplicationContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "text/csv");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
          promise.reject("INSERT_FAILED", "无法在下载目录创建文件");
          return;
        }

        OutputStream os = resolver.openOutputStream(uri);
        if (os == null) {
          promise.reject("OPEN_FAILED", "无法打开文件写入流");
          return;
        }
        try {
          os.write(bytes);
          os.flush();
        } finally {
          os.close();
        }

        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, values, null, null);
        savedPath = Environment.DIRECTORY_DOWNLOADS + "/" + fileName;
        Log.d(TAG, "writeCsv via MediaStore: " + savedPath + ", bytes=" + bytes.length);
      } else {
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!dir.exists() && !dir.mkdirs()) {
          promise.reject("DIR_FAILED", "无法创建下载目录");
          return;
        }
        File file = new File(dir, fileName);
        OutputStream os = new FileOutputStream(file);
        try {
          os.write(bytes);
          os.flush();
        } finally {
          os.close();
        }
        savedPath = file.getAbsolutePath();
        Log.d(TAG, "writeCsv via File: " + savedPath + ", bytes=" + bytes.length);
      }

      WritableMap result = Arguments.createMap();
      result.putBoolean("success", true);
      result.putString("path", savedPath);
      result.putInt("bytes", bytes.length);
      promise.resolve(result);
    } catch (Exception e) {
      Log.e(TAG, "writeCsv failed: " + e.getMessage(), e);
      promise.reject("WRITE_FAILED", e.getMessage() != null ? e.getMessage() : "写入失败");
    }
  }
}
