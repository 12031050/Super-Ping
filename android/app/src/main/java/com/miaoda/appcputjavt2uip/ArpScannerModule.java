package com.miaoda.appcputjavt2uip;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.provider.Settings;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.io.BufferedReader;
import java.io.FileReader;
import java.io.InputStreamReader;
import java.util.LinkedHashMap;
import java.util.Map;

import rikka.shizuku.Shizuku;

/**
 * 读取邻居表（IP -> MAC），用于给扫描结果补齐 MAC 地址。
 *
 * Android 10+ 普通 app 读 /proc/net/arp 会 EACCES，ip neigh 也拿不到条目。
 * 因此优先走 Shizuku（以 shell/ADB uid 2000 身份执行，可正常读邻居表），
 * 无 Shizuku 时降级到普通 exec（老系统可用）。
 */
public class ArpScannerModule extends ReactContextBaseJavaModule {
  private static final String TAG = "ArpScanner";
  /** requestCode 需唯一，JS 侧用同一个码监听授权结果 */
  private static final int REQ_CODE_SHIZUKU = 1001;

  public ArpScannerModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "ArpScanner";
  }

  /**
   * 查询 Shizuku 状态，供 JS 决定分步引导。
   * notInstalled: 未安装 Shizuku Manager
   * notRunning: 已安装但服务未启动（binder 不通）
   * needPermission: 服务已就绪但未授权
   * ready: 可用
   */
  @ReactMethod
  public void getShizukuState(Promise promise) {
    WritableMap m = Arguments.createMap();
    try {
      if (!isShizukuInstalled()) {
        m.putString("state", "notInstalled");
        m.putInt("uid", -1);
      } else if (Shizuku.isPreV11() || !Shizuku.pingBinder()) {
        m.putString("state", "notRunning");
        m.putInt("uid", -1);
      } else if (Shizuku.checkSelfPermission() == android.content.pm.PackageManager.PERMISSION_GRANTED) {
        m.putString("state", "ready");
        m.putInt("uid", Shizuku.getUid());
      } else {
        m.putString("state", "needPermission");
        m.putInt("uid", Shizuku.getUid());
      }
    } catch (Throwable t) {
      m.putString("state", "notInstalled");
      m.putInt("uid", -1);
    }
    promise.resolve(m);
  }

  /** Shizuku Manager 是否已安装 */
  private boolean isShizukuInstalled() {
    try {
      getReactApplicationContext().getPackageManager()
          .getPackageInfo("moe.shizuku.privileged.api", 0);
      return true;
    } catch (PackageManager.NameNotFoundException e) {
      return false;
    }
  }

  /** 打开 Shizuku Manager（未安装返回 false） */
  @ReactMethod
  public void openShizukuApp(Promise promise) {
    try {
      PackageManager pm = getReactApplicationContext().getPackageManager();
      Intent intent = pm.getLaunchIntentForPackage("moe.shizuku.privileged.api");
      if (intent == null) {
        promise.resolve(false);
        return;
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getReactApplicationContext().startActivity(intent);
      promise.resolve(true);
    } catch (Throwable t) {
      Log.d(TAG, "openShizukuApp err: " + t.getMessage());
      promise.resolve(false);
    }
  }

  /** 打开系统开发者选项（无线调试从这里进入） */
  @ReactMethod
  public void openDeveloperOptions(Promise promise) {
    try {
      Intent intent = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      getReactApplicationContext().startActivity(intent);
      promise.resolve(true);
    } catch (Throwable t) {
      Log.d(TAG, "openDeveloperOptions err: " + t.getMessage());
      promise.resolve(false);
    }
  }

  /** JS 调用：弹 Shizuku 授权框 */
  @ReactMethod
  public void requestShizukuPermission(Promise promise) {
    try {
      if (Shizuku.isPreV11() || !Shizuku.pingBinder()) {
        promise.resolve(false);
        return;
      }
      if (Shizuku.checkSelfPermission() == android.content.pm.PackageManager.PERMISSION_GRANTED) {
        promise.resolve(true);
        return;
      }
      Shizuku.addRequestPermissionResultListener(
          new Shizuku.OnRequestPermissionResultListener() {
            @Override
            public void onRequestPermissionResult(int requestCode, int grantResult) {
              if (requestCode == REQ_CODE_SHIZUKU) {
                Shizuku.removeRequestPermissionResultListener(this);
                boolean granted = grantResult == android.content.pm.PackageManager.PERMISSION_GRANTED;
                Log.d(TAG, "Shizuku permission result=" + granted);
              }
            }
          });
      Shizuku.requestPermission(REQ_CODE_SHIZUKU);
      promise.resolve(true);
    } catch (Throwable t) {
      Log.d(TAG, "requestShizukuPermission err: " + t.getMessage());
      promise.resolve(false);
    }
  }

  @ReactMethod
  public void getArpEntries(Promise promise) {
    // ip -> mac，用 LinkedHashMap 去重
    Map<String, String> found = new LinkedHashMap<>();
    boolean viaShizuku = shizukuAvailable();

    int neighCount = readFromIpNeigh(found, viaShizuku);
    int procCount = readFromProcArp(found, viaShizuku);

    Log.d(TAG, "getArpEntries: viaShizuku=" + viaShizuku
        + ", ip neigh=" + neighCount + ", /proc/net/arp=" + procCount
        + ", merged=" + found.size());

    WritableArray result = Arguments.createArray();
    for (Map.Entry<String, String> e : found.entrySet()) {
      WritableMap entry = Arguments.createMap();
      entry.putString("ip", e.getKey());
      entry.putString("mac", e.getValue());
      entry.putString("flags", "0x2");
      result.pushMap(entry);
    }
    promise.resolve(result);
  }

  /**
   * 读取本机 wlan0 的真实 MAC。
   * Android 6+ WifiManager.getMacAddress() 只返回假的 02:00:...，/sys 节点普通身份读不到，
   * 因此优先用 Shizuku（shell 身份）执行 `ip addr show wlan0` 解析 link/ether，
   * 无权限时兜底直接 cat /sys/class/net/wlan0/address（老系统可用）。
   * 返回空字符串表示读不到。
   */
  @ReactMethod
  public void getLocalMac(Promise promise) {
    String mac = "";
    boolean viaShizuku = shizukuAvailable();
    // 方式1：Shizuku shell 执行 ip addr show wlan0
    BufferedReader reader = execReader(new String[] { "ip", "addr", "show", "wlan0" }, viaShizuku);
    if (reader != null) {
      try {
        String line;
        while ((line = reader.readLine()) != null) {
          // 例:     link/ether 4e:1f:8e:1b:dd:dc brd ff:ff:ff:ff:ff:ff
          String[] parts = line.trim().split("\\s+");
          if (parts.length >= 2 && "link/ether".equals(parts[0]) && isValidMac(parts[1])) {
            mac = parts[1].toLowerCase();
            break;
          }
        }
      } catch (Exception e) {
        Log.d(TAG, "getLocalMac ip addr read failed: " + e.getMessage());
      } finally {
        try { reader.close(); } catch (Exception ignored) { }
      }
    }
    // 方式2：兜底直接读 /sys 节点
    if (mac.isEmpty()) {
      BufferedReader sysReader = null;
      try {
        sysReader = new BufferedReader(new FileReader("/sys/class/net/wlan0/address"));
        String line = sysReader.readLine();
        if (line != null && isValidMac(line.trim())) {
          mac = line.trim().toLowerCase();
        }
      } catch (Exception e) {
        Log.d(TAG, "getLocalMac /sys read failed: " + e.getMessage());
      } finally {
        if (sysReader != null) {
          try { sysReader.close(); } catch (Exception ignored) { }
        }
      }
    }
    Log.d(TAG, "getLocalMac: viaShizuku=" + viaShizuku + ", mac=" + mac);
    promise.resolve(mac);
  }

  /** Shizuku 是否就绪且有权限 */
  private boolean shizukuAvailable() {
    try {
      return !Shizuku.isPreV11() && Shizuku.pingBinder()
          && Shizuku.checkSelfPermission() == android.content.pm.PackageManager.PERMISSION_GRANTED;
    } catch (Throwable t) {
      return false;
    }
  }

  /** 执行读命令：优先 Shizuku shell 身份，失败退回普通 exec */
  private BufferedReader execReader(String[] cmd, boolean useShizuku) {
    try {
      Process p = useShizuku ? Shizuku.newProcess(cmd, null, null)
          : Runtime.getRuntime().exec(cmd);
      return new BufferedReader(new InputStreamReader(p.getInputStream()));
    } catch (Throwable e) {
      if (useShizuku) {
        Log.d(TAG, "Shizuku exec failed, fallback to normal: " + e.getMessage());
        try {
          Process p = Runtime.getRuntime().exec(cmd);
          return new BufferedReader(new InputStreamReader(p.getInputStream()));
        } catch (Throwable e2) {
          return null;
        }
      }
      Log.d(TAG, "exec failed: " + e.getMessage());
      return null;
    }
  }

  /** ip neigh show，返回解析条数 */
  private int readFromIpNeigh(Map<String, String> out, boolean viaShizuku) {
    BufferedReader reader = execReader(new String[] { "ip", "neigh", "show" }, viaShizuku);
    if (reader == null) return 0;
    try {
      String line;
      int count = 0;
      while ((line = reader.readLine()) != null) {
        // 例: 192.168.1.1 dev wlan0 lladdr 04:ab:08:4d:90:65 REACHABLE
        String[] parts = line.trim().split("\\s+");
        String ip = null;
        String mac = null;
        boolean usable = true;
        for (int i = 0; i < parts.length; i++) {
          if (i == 0) ip = parts[i];
          if ("lladdr".equals(parts[i]) && i + 1 < parts.length) mac = parts[i + 1];
          if ("FAILED".equals(parts[i]) || "INCOMPLETE".equals(parts[i])) usable = false;
        }
        if (ip != null && mac != null && usable && isValidMac(mac)) {
          if (!out.containsKey(ip)) count++;
          out.put(ip, mac);
        }
      }
      return count;
    } catch (Exception e) {
      Log.d(TAG, "ip neigh read failed: " + e.getMessage());
      return 0;
    } finally {
      try { reader.close(); } catch (Exception ignored) { }
    }
  }

  /** /proc/net/arp，返回解析条数 */
  private int readFromProcArp(Map<String, String> out, boolean viaShizuku) {
    BufferedReader reader = null;
    try {
      if (viaShizuku) {
        reader = execReader(new String[] { "cat", "/proc/net/arp" }, true);
      } else {
        reader = new BufferedReader(new FileReader("/proc/net/arp"));
      }
      if (reader == null) return 0;
      String line;
      boolean header = true;
      int count = 0;
      while ((line = reader.readLine()) != null) {
        if (header) { header = false; continue; }
        String[] parts = line.trim().split("\\s+");
        if (parts.length < 4) continue;
        String ip = parts[0];
        String flags = parts[2];
        String mac = parts[3];
        if (!isValidMac(mac) || !isComplete(flags)) continue;
        if (!out.containsKey(ip)) count++;
        out.put(ip, mac);
      }
      return count;
    } catch (Exception e) {
      Log.d(TAG, "/proc/net/arp failed: " + e.getMessage());
      return 0;
    } finally {
      if (reader != null) {
        try { reader.close(); } catch (Exception ignored) { }
      }
    }
  }

  private static boolean isValidMac(String mac) {
    return mac != null && mac.matches("([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}")
        && !"00:00:00:00:00:00".equals(mac);
  }

  /** ARP 标志位 0x2 = ATF_COM，表示已完成地址解析 */
  private boolean isComplete(String flags) {
    try {
      return (Integer.parseInt(flags, 16) & 0x2) != 0;
    } catch (Exception e) {
      return false;
    }
  }
}
