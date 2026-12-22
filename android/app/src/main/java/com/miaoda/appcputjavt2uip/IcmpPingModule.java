package com.miaoda.appcputjavt2uip;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * ICMP Ping 探测模块。
 *
 * 普通 Android app 无需 root 即可执行 /system/bin/ping
 * （系统 ping_group_range = 0 2147483647，允许所有用户发 ICMP）。
 * 相比 TCP 端口探测，ICMP 能发现"在线但没开任何端口"的设备，
 * 这才是局域网主机发现的可靠方式。
 */
public class IcmpPingModule extends ReactContextBaseJavaModule {
  private static final String TAG = "IcmpPing";
  /** 从 ping 输出里提取 time=xx.x ms 的延迟 */
  private static final Pattern TIME_PATTERN = Pattern.compile("time[=:]\\s*([\\d.]+)\\s*ms");
  /** 线程池最大并发，避免一次发太多进程 */
  private static final int MAX_THREADS = 48;

  private final ExecutorService pool = Executors.newFixedThreadPool(MAX_THREADS);

  public IcmpPingModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public String getName() {
    return "IcmpPing";
  }

  /**
   * 批量 ping：一次传入多个 IP，原生层并发执行，返回结果数组。
   * 每项 { ip, latency, online }：latency 为毫秒（找不到时间则为 0），online 为是否收到回包。
   *
   * @param ips       IP 数组
   * @param timeoutMs 单个 ping 的最长等待（毫秒），用于 destroy 保护
   */
  @ReactMethod
  public void pingBatch(ReadableArray ips, int timeoutMs, Promise promise) {
    final int count = ips.size();
    final int timeout = timeoutMs > 0 ? timeoutMs : 1500;
    List<Future<WritableMap>> futures = new ArrayList<>(count);

    for (int i = 0; i < count; i++) {
      final String ip = ips.getString(i);
      futures.add(pool.submit(new Callable<WritableMap>() {
        @Override
        public WritableMap call() {
          return pingOne(ip, timeout);
        }
      }));
    }

    WritableArray result = Arguments.createArray();
    for (int i = 0; i < count; i++) {
      try {
        result.pushMap(futures.get(i).get(timeout + 3000L, TimeUnit.MILLISECONDS));
      } catch (Exception e) {
        // 单个失败不影响整批：构造一个离线项占位
        WritableMap m = Arguments.createMap();
        m.putString("ip", ips.getString(i));
        m.putDouble("latency", 0);
        m.putBoolean("online", false);
        result.pushMap(m);
      }
    }
    promise.resolve(result);
  }

  /** 单主机 ping，供单 PING 模式使用 */
  @ReactMethod
  public void pingOnce(String ip, int timeoutMs, Promise promise) {
    final int timeout = timeoutMs > 0 ? timeoutMs : 1500;
    try {
      promise.resolve(pingOne(ip, timeout));
    } catch (Exception e) {
      promise.reject("PING_ERROR", e.getMessage());
    }
  }

  private WritableMap pingOne(String ip, int timeoutMs) {
    WritableMap m = Arguments.createMap();
    m.putString("ip", ip);
    double latency = 0;
    boolean online = false;

    Process process = null;
    try {
      // -c 1 发一个包；-W 是等待回包的秒数（至少 1）；-n 不做 DNS 反解，更快
      int waitSec = Math.max(1, (int) Math.ceil(timeoutMs / 1000.0));
      ProcessBuilder pb = new ProcessBuilder(
          "/system/bin/ping", "-c", "1", "-W", String.valueOf(waitSec), "-n", ip);
      pb.redirectErrorStream(true);
      process = pb.start();

      StringBuilder output = new StringBuilder();
      BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()));
      String line;
      while ((line = reader.readLine()) != null) {
        output.append(line).append('\n');
        Matcher matcher = TIME_PATTERN.matcher(line);
        if (matcher.find()) {
          try {
            latency = Double.parseDouble(matcher.group(1));
          } catch (NumberFormatException ignored) {
            // 保留 0
          }
        }
      }
      reader.close();

      boolean finished = process.waitFor(timeoutMs + 1500L, TimeUnit.MILLISECONDS);
      if (!finished && process != null) {
        process.destroy();
      }
      String out = output.toString();
      // 收到回包：exitCode==0 且输出含 "1 received"
      online = out.contains("1 received") || (out.contains("time=") && latency > 0);
    } catch (Exception e) {
      online = false;
    } finally {
      if (process != null) {
        try {
          process.destroy();
        } catch (Exception ignored) {
          // no-op
        }
      }
    }

    m.putDouble("latency", latency);
    m.putBoolean("online", online);
    return m;
  }
}
