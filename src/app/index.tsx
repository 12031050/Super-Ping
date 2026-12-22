/**
 * 超级PING - 主页面
 * 功能：单 PING（单目标持续探测）/ 群 PING（网段批量扫描），双模式切换
 */

import * as Network from 'expo-network';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import ControlPanel, { DEFAULT_PORTS } from '@/components/ControlPanel';
import GridView from '@/components/GridView';
import ListView from '@/components/ListView';
import MetricCards from '@/components/MetricCards';
import ModeSwitcher, { PingMode } from '@/components/ModeSwitcher';
import SinglePingPanel from '@/components/SinglePingPanel';
import ScanStatusBar from '@/components/StatusBar';
import { formatElapsed } from '@/lib/format';
import { exportCsvFile } from '@/lib/csvExport';
import {
  getLocalMac,
  getShizukuState,
  openDeveloperOptions,
  openShizukuApp,
  requestShizukuPermission,
  ShizukuState,
} from '@/lib/arpScanner';
import ShizukuGuide from '@/components/ShizukuGuide';
import {
  getStatusColor,
  getStatusLabel,
  HostResult,
  initResults,
  scanSubnet,
} from '@/lib/pingScanner';

type ViewMode = 'grid' | 'list';

function formatTime(d: Date): string {
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

/** IP 段格式校验：三段十进制且每段 0-255 */
function isValidIpPrefix(prefix: string): boolean {
  const parts = prefix.trim().split('.');
  if (parts.length !== 3) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

/** 判定为「已响应」的设备：online / slow / offline 三种状态都代表主机有回包 */
function isResponded(result: HostResult): boolean {
  return (
    result.status === 'online' ||
    result.status === 'slow' ||
    result.status === 'offline'
  );
}

function PingToolScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<PingMode>('single');
  const [ipPrefix, setIpPrefix] = useState('192.168.1');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [results, setResults] = useState<HostResult[]>(() => initResults('192.168.1'));
  const [scanning, setScanning] = useState(false);
  const [localIp, setLocalIp] = useState('');
  const [localMac, setLocalMac] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [elapsed, setElapsed] = useState('');
  const [selectedHost, setSelectedHost] = useState<HostResult | null>(null);
  const [customPorts, setCustomPorts] = useState<number[]>(DEFAULT_PORTS);
  // 扫描完成且无在线设备时的提示状态
  const [noDeviceHint, setNoDeviceHint] = useState(false);
  // 实时耗时（毫秒），扫描中由定时器刷新
  const [elapsedMs, setElapsedMs] = useState(0);
  // 本轮是否启动过扫描（区分「未开始」与「已完成」）
  const [scanStarted, setScanStarted] = useState(false);
  // Shizuku 授权状态（MAC 补齐依赖它）
  const [shizukuState, setShizukuState] = useState<ShizukuState>('notInstalled');
  // Shizuku 安装引导弹窗（Tab 栏右侧小入口点开）
  const [showGuide, setShowGuide] = useState(false);
  // 保存结果提示弹窗
  const [saveNotice, setSaveNotice] = useState<{ title: string; message: string } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const startTimestampRef = useRef<number>(0);

  // 扫描期间实时刷新耗时
  useEffect(() => {
    if (!scanning) return;
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - startTimestampRef.current);
    }, 200);
    return () => clearInterval(timer);
  }, [scanning]);

  // 获取本机IP并自动填充前缀
  useEffect(() => {
    (async () => {
      try {
        const ip = await Network.getIpAddressAsync();
        setLocalIp(ip || '');
        if (ip) {
          const parts = ip.split('.');
          if (parts.length === 4) {
            const prefix = parts.slice(0, 3).join('.');
            setIpPrefix(prefix);
            setResults(initResults(prefix));
          }
        }
      } catch {
        setLocalIp('');
      }
    })();
  }, []);

  // Shizuku 授权状态轮询（MAC 补齐依赖它）
  // 注意：ready 后不再停止轮询。服务被杀 / 手机重启导致状态跌落时，
  // 必须能自动回退到引导入口并清空本机 MAC，否则状态机会单向锁死在 ready。
  // 未就绪 3s 轮询（授权后快速感知），就绪后降为 10s 低频；
  // App 回到前台会立即重查一次，覆盖后台期间服务被杀的场景。
  const lastShizukuStateRef = useRef<ShizukuState | null>(null);
  const lastMacRef = useRef<string>('');

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const check = async () => {
      try {
        const s = await getShizukuState();
        if (!alive) return;

        // 仅在状态变化时更新，避免定时器反复触发无谓重渲染
        if (s.state !== lastShizukuStateRef.current) {
          lastShizukuStateRef.current = s.state;
          setShizukuState(s.state);
        }

        if (s.state === 'ready') {
          // 就绪：读本机真实 MAC（走 shell 身份），仅在变化时写入
          const mac = (await getLocalMac()) || '--';
          if (alive && mac !== lastMacRef.current) {
            lastMacRef.current = mac;
            setLocalMac(mac);
          }
        } else if (lastMacRef.current) {
          // 状态跌落（服务被杀 / 重启 / 取消授权）：清空 MAC，恢复引导入口
          lastMacRef.current = '';
          setLocalMac('');
        }
      } catch {
        // 查询异常按未就绪处理，下一轮继续探测
        if (!alive) return;
        if (lastShizukuStateRef.current !== 'notInstalled') {
          lastShizukuStateRef.current = 'notInstalled';
          setShizukuState('notInstalled');
        }
        if (lastMacRef.current) {
          lastMacRef.current = '';
          setLocalMac('');
        }
      } finally {
        if (alive) {
          const delay = lastShizukuStateRef.current === 'ready' ? 10000 : 3000;
          timer = setTimeout(() => void check(), delay);
        }
      }
    };

    void check();

    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active' && alive) {
        if (timer) clearTimeout(timer);
        void check();
      }
    });

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  // 请求 Shizuku 授权
  const handleEnableShizuku = useCallback(async () => {
    await requestShizukuPermission();
    const s = await getShizukuState();
    setShizukuState(s.state);
  }, []);

  // 打开 Shizuku Manager（未启动时引导用户在其中启动服务）
  const handleOpenShizuku = useCallback(() => {
    void openShizukuApp();
  }, []);

  // 打开系统开发者选项（配置无线调试/USB调试安全设置）
  const handleOpenDevOptions = useCallback(() => {
    void openDeveloperOptions();
  }, []);

  // 模式切换：中止当前扫描任务并清理状态
  const handleModeChange = useCallback((next: PingMode) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setScanning(false);
    setNoDeviceHint(false);
    setSelectedHost(null);
    setElapsedMs(0);
    setScanStarted(false);
    setMode(next);
  }, []);

  // IP变化时重置结果
  const handleIpChange = useCallback((v: string) => {
    setIpPrefix(v);
    setResults(initResults(v));
    setStartTime('');
    setEndTime('');
    setElapsed('');
    setElapsedMs(0);
    setScanStarted(false);
    setNoDeviceHint(false);
  }, []);

  // 开始扫描
  const handleStart = useCallback(() => {
    const trimmed = ipPrefix.trim();
    if (!isValidIpPrefix(trimmed)) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setScanning(true);
    setResults(initResults(trimmed));
    setEndTime('');
    setElapsed('');
    setElapsedMs(0);
    setScanStarted(true);
    setNoDeviceHint(false);

    const now = new Date();
    startTimestampRef.current = Date.now();
    setStartTime(formatTime(now));

    scanSubnet(
      trimmed,
      8,
      (result) => {
        setResults((prev) => {
          const next = [...prev];
          next[result.index] = result;
          return next;
        });
      },
      controller.signal,
      customPorts,
    ).then(() => {
      if (controller.signal.aborted) return;
      const endTs = Date.now();
      setEndTime(formatTime(new Date()));
      setElapsed(formatElapsed(endTs - startTimestampRef.current));
      setElapsedMs(endTs - startTimestampRef.current);
      setScanning(false);
      // 扫描完成后检查是否有设备响应，没有则提示
      setResults((prev) => {
        const hasResponded = prev.some(isResponded);
        setNoDeviceHint(!hasResponded);
        return prev;
      });
    });
  }, [ipPrefix, customPorts]);

  // 停止扫描
  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
    const endTs = Date.now();
    setEndTime(formatTime(new Date()));
    setElapsed(formatElapsed(endTs - startTimestampRef.current));
    setElapsedMs(endTs - startTimestampRef.current);
    setScanning(false);
  }, []);

  // 保存结果：导出 CSV 到手机「下载」目录
  const handleSave = useCallback(async () => {
    const scanned = results.filter((r) => r.status !== 'idle');
    if (scanned.length === 0) {
      setSaveNotice({ title: '暂无数据', message: '请先开始扫描，完成后再保存结果。' });
      return;
    }

    // CSV 单元格转义：含逗号/引号/换行时用双引号包裹
    const cell = (v: string | number | null | undefined): string => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const row = (...cells: (string | number | null | undefined)[]): string =>
      cells.map(cell).join(',');
    const statusText: Record<string, string> = {
      online: '在线',
      slow: '较慢',
      offline: '有响应',
      timeout: '无响应',
      scanning: '扫描中',
      idle: '未扫描',
    };
    const sourceText: Record<string, string> = {
      icmp: 'ICMP',
      port: 'TCP端口',
      arp: 'ARP缓存',
    };

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const fileName = `超级PING_${ipPrefix.trim()}_${stamp}.csv`;

    const lines: string[] = [
      row('超级PING 扫描报告'),
      row('扫描网段', `${ipPrefix.trim()}.x`),
      row('开始时间', startTime || '--'),
      row('结束时间', endTime || '--'),
      row('总耗时', elapsed || '--'),
      row('本机IP', localIp || '--'),
      row('本机MAC', localMac || '--'),
      row('在线设备', String(scanned.filter(isResponded).length)),
      row('扫描主机', String(scanned.length)),
      row(''),
      row('序号', 'IP地址', 'MAC地址', '状态', '延迟(ms)', '探测来源'),
    ];
    scanned.forEach((r, i) => {
      lines.push(
        row(
          i + 1,
          r.ip,
          r.mac && r.mac !== '--' ? r.mac : '',
          statusText[r.status] ?? r.status,
          r.latency ?? '',
          r.source ? (sourceText[r.source] ?? r.source) : '',
        ),
      );
    });

    // BOM 让 Excel / WPS 正确识别中文
    const content = `\uFEFF${lines.join('\r\n')}\r\n`;
    const result = await exportCsvFile(content, fileName);
    if (result.success) {
      setSaveNotice({
        title: '保存成功',
        message: `CSV 已导出到手机「下载」目录：\n${fileName}\n\n用文件管理或 WPS 打开即可查看。`,
      });
    } else {
      setSaveNotice({ title: '保存失败', message: '无法写入下载目录，请稍后重试。' });
    }
  }, [results, ipPrefix, startTime, endTime, elapsed, localIp, localMac]);

  const respondedCount = results.filter(isResponded).length;
  const totalScanned = results.filter((r) => r.status !== 'idle').length;

  const ipError =
    ipPrefix.length > 0 && !isValidIpPrefix(ipPrefix.trim())
      ? '请输入正确格式，如 192.168.1（每段 0-255）'
      : '';

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {/* 顶栏 */}
      <View
        className="flex-row items-center px-4 py-2 border-b border-border"
        style={{ backgroundColor: '#165DFF' }}
      >
        <Text className="text-base font-bold text-white flex-1">超级PING</Text>
        <Text className="text-xs" style={{ color: '#BFD7FF' }}>网络检测工具</Text>
      </View>

      {/* 模式切换卡 */}
      <View className="pt-1.5">
        <ModeSwitcher
          mode={mode}
          onChange={handleModeChange}
          disabled={scanning}
        />
      </View>

      {mode === 'single' ? (
        /* ============ 单 PING 模式 ============ */
        <SinglePingPanel localIp={localIp} />
      ) : (
        /* ============ 群 PING 模式 ============ */
        <>
          {/* 控制面板 */}
          <ControlPanel
            ipPrefix={ipPrefix}
            onIpChange={handleIpChange}
            ports={customPorts}
            onPortsChange={setCustomPorts}
            scanning={scanning}
            onStart={handleStart}
            onStop={handleStop}
            onSave={handleSave}
          />

          {/* 指标卡：扫描状态可视化 */}
          <MetricCards
            onlineCount={respondedCount}
            scannedCount={totalScanned}
            totalCount={256}
            elapsedMs={elapsedMs}
            scanning={scanning}
            started={scanStarted}
          />

          {/* IP格式错误提示 */}
          {ipError ? (
            <View className="bg-destructive/10 px-4 py-1">
              <Text className="text-xs text-destructive">{ipError}</Text>
            </View>
          ) : null}

          {/* 视图切换Tab */}
          <View className="flex-row bg-card border-b border-border px-4">
            {(['grid', 'list'] as ViewMode[]).map((modeItem) => (
              <Pressable
                key={modeItem}
                className="py-1.5 mr-6 active:opacity-70"
                onPress={() => setViewMode(modeItem)}
                style={{
                  borderBottomWidth: viewMode === modeItem ? 2 : 0,
                  borderBottomColor: '#165DFF',
                }}
              >
                <Text
                  className="text-sm font-medium"
                  style={{ color: viewMode === modeItem ? '#165DFF' : '#86909C' }}
                >
                  {modeItem === 'grid' ? '图形显示' : '表单显示'}
                </Text>
              </Pressable>
            ))}
            <View className="flex-1 justify-center items-end">
              {scanning ? (
                <Text className="text-xs text-muted-foreground">
                  已扫描 {totalScanned} / 256
                </Text>
              ) : (
                <Pressable
                  onPress={() => setShowGuide(true)}
                  className="active:opacity-70"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text
                    className="text-[11px]"
                    style={{ color: shizukuState === 'ready' ? '#00A870' : '#D46B08' }}
                  >
                    {shizukuState === 'ready' ? 'MAC 已就绪 · 查看 ›' : 'MAC 未设置 · 点此 ›'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* 内容区域 */}
          <View className="flex-1">
            {/* 扫描完成无在线设备提示 */}
            {noDeviceHint && !scanning && (
              <View
                className="mx-4 mt-3 flex-row items-center gap-2 rounded-lg px-4 py-3"
                style={{ backgroundColor: '#FFF7E6', borderWidth: 1, borderColor: '#FFD666' }}
              >
                <Text style={{ fontSize: 18 }}>⚠️</Text>
                <View className="flex-1">
                  <Text className="text-sm font-semibold" style={{ color: '#D46B08' }}>
                    未发现在线设备
                  </Text>
                  <Text className="text-xs" style={{ color: '#AD6800' }}>
                    该网段无设备响应，请确认 IP 段或探测端口是否正确
                  </Text>
                </View>
              </View>
            )}
            {viewMode === 'grid' ? (
              <GridView results={results} onCellPress={(r) => setSelectedHost(r)} />
            ) : (
              <ListView results={results} />
            )}
          </View>

          {/* 选中主机详情浮层 */}
          {selectedHost && selectedHost.status !== 'idle' && (
            <Pressable
              className="absolute inset-0 items-center justify-center"
              style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
              onPress={() => setSelectedHost(null)}
            >
              <View className="bg-card rounded-2xl p-5 mx-6 gap-3" style={{ minWidth: 260 }}>
                <Text className="text-base font-bold text-foreground">主机详情</Text>
                <View className="gap-2">
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">IP地址</Text>
                    <Text className="text-sm font-mono text-foreground">{selectedHost.ip}</Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">MAC地址</Text>
                    <Text className="text-sm font-mono text-foreground">{selectedHost.mac}</Text>
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-sm text-muted-foreground">状态</Text>
                    <View className="flex-row items-center gap-2">
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: getStatusColor(selectedHost.status),
                        }}
                      />
                      <Text className="text-sm font-mono text-foreground">
                        {getStatusLabel(selectedHost)}
                      </Text>
                    </View>
                  </View>
                </View>
                <Pressable
                  className="bg-primary rounded-lg py-2 items-center active:opacity-80"
                  onPress={() => setSelectedHost(null)}
                >
                  <Text className="text-sm font-semibold text-primary-foreground">关闭</Text>
                </Pressable>
              </View>
            </Pressable>
          )}

          {/* 底部状态栏 */}
          <ScanStatusBar
            localIp={localIp}
            localMac={localMac}
            startTime={startTime}
            endTime={endTime}
            elapsed={elapsed}
            onlineCount={respondedCount}
            totalScanned={totalScanned}
            scanning={scanning}
          />
        </>
      )}

      {/* Shizuku 安装引导弹窗（Tab 栏右侧小入口点开；关闭不影响扫描） */}
      <ShizukuGuide
        visible={showGuide}
        onClose={() => setShowGuide(false)}
        state={shizukuState}
        onAuthorize={handleEnableShizuku}
        onOpenShizuku={handleOpenShizuku}
        onOpenDevOptions={handleOpenDevOptions}
      />

      {/* 保存 CSV 结果提示浮层 */}
      {saveNotice && (
        <Pressable
          className="absolute inset-0 items-center justify-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          onPress={() => setSaveNotice(null)}
        >
          <View className="bg-card rounded-2xl p-5 mx-6 gap-3" style={{ minWidth: 280, maxWidth: 340 }}>
            <Text className="text-base font-bold text-foreground">{saveNotice.title}</Text>
            <Text className="text-sm leading-5 text-muted-foreground">{saveNotice.message}</Text>
            <Pressable
              className="bg-primary rounded-lg py-2 items-center active:opacity-80"
              onPress={() => setSaveNotice(null)}
            >
              <Text className="text-sm font-semibold text-primary-foreground">知道了</Text>
            </Pressable>
          </View>
        </Pressable>
      )}

      <View style={{ height: insets.bottom, backgroundColor: '#1D2129' }} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PingToolScreen />
    </SafeAreaProvider>
  );
}
