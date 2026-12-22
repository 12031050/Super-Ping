/**
 * 单 PING 面板 - 单目标持续探测
 * 目标 IP 输入 → 大号当前延迟 → 四项统计 → 延迟走势曲线 → 包统计
 */

import { Play, Square } from '@/components/icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  DEFAULT_PORTS,
  EMPTY_STATS,
  getStability,
  ProbeSample,
  runSinglePing,
  SinglePingStats,
  STABILITY_COLOR,
  STABILITY_LABEL,
} from '@/lib/singlePing';
import LatencyChart from './LatencyChart';

interface SinglePingPanelProps {
  /** 本机 IP，用于默认填充目标 */
  localIp: string;
}

const IP_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;

function isValidIp(ip: string): boolean {
  if (!IP_REGEX.test(ip)) return false;
  return ip.split('.').every((part) => {
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

export default function SinglePingPanel({ localIp }: SinglePingPanelProps) {
  const [targetIp, setTargetIp] = useState('');
  const [running, setRunning] = useState(false);
  const [samples, setSamples] = useState<ProbeSample[]>([]);
  const [stats, setStats] = useState<SinglePingStats>(EMPTY_STATS);
  const [elapsed, setElapsed] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const startTimestampRef = useRef<number>(0);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 本机 IP 变化时，默认填入网关（.1）作为探测目标
  useEffect(() => {
    if (targetIp) return;
    if (!localIp) return;
    const parts = localIp.split('.');
    if (parts.length === 4) {
      setTargetIp(`${parts[0]}.${parts[1]}.${parts[2]}.1`);
    }
  }, [localIp]);

  // 卸载时清理定时器与探测任务
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    };
  }, []);

  const handleStart = useCallback(() => {
    const ip = targetIp.trim();
    if (!isValidIp(ip)) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setRunning(true);
    setSamples([]);
    setStats(EMPTY_STATS);
    startTimestampRef.current = Date.now();

    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    elapsedTimerRef.current = setInterval(() => {
      const sec = Math.floor((Date.now() - startTimestampRef.current) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      setElapsed(`${mm}:${ss}`);
    }, 1000);

    runSinglePing(
      ip,
      (nextSamples, nextStats) => {
        setSamples(nextSamples);
        setStats(nextStats);
      },
      controller.signal,
      DEFAULT_PORTS,
    ).finally(() => {
      if (elapsedTimerRef.current) {
        clearInterval(elapsedTimerRef.current);
        elapsedTimerRef.current = null;
      }
      setRunning(false);
    });
  }, [targetIp]);

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    setRunning(false);
  }, []);

  const ipError = targetIp.length > 0 && !isValidIp(targetIp.trim())
    ? '请输入正确 IP，如 192.168.1.1'
    : '';

  const stability = getStability(stats);

  return (
    <View className="flex-1">
      {/* 目标 IP 输入 */}
      <View className="px-4 pt-3 pb-2 gap-1">
        <Text className="text-xs font-semibold text-muted-foreground">目标 IP</Text>
        <View className="flex-row items-center gap-2">
          <TextInput
            className="flex-1 bg-secondary border border-border rounded px-3 py-2 text-sm text-foreground font-mono"
            value={targetIp}
            onChangeText={setTargetIp}
            placeholder="例如：192.168.1.1"
            placeholderTextColor="#C7C7CC"
            editable={!running}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numeric"
            returnKeyType="done"
            onSubmitEditing={handleStart}
          />
          {running ? (
            <Pressable
              className="flex-row items-center justify-center gap-1 rounded px-4 py-2 active:opacity-80"
              style={{ backgroundColor: '#FF3B30' }}
              onPress={handleStop}
            >
              <Square size={16} color="#fff" />
              <Text className="text-sm font-semibold text-white">停止</Text>
            </Pressable>
          ) : (
            <Pressable
              className="flex-row items-center justify-center gap-1 bg-primary rounded px-4 py-2 active:opacity-80"
              onPress={handleStart}
            >
              <Play size={16} color="#fff" />
              <Text className="text-sm font-semibold text-primary-foreground">开始</Text>
            </Pressable>
          )}
        </View>
        {ipError ? (
          <Text className="text-xs text-destructive">{ipError}</Text>
        ) : null}
        <Text className="text-xs text-muted-foreground">
          探测端口 {DEFAULT_PORTS.join(' / ')} · 任一端口通即判定在线
        </Text>
      </View>

      {/* 当前延迟大卡 */}
      <View className="mx-4 mt-1 bg-card border border-border rounded-lg p-4">
        <View className="flex-row items-end justify-between">
          <View>
            <Text className="text-xs text-muted-foreground">当前延迟</Text>
            <View className="flex-row items-baseline gap-1 mt-0.5">
              <Text className="text-4xl font-medium text-foreground">
                {stats.current ?? '--'}
              </Text>
              <Text className="text-sm text-muted-foreground">ms</Text>
            </View>
          </View>
          <View className="items-end gap-1">
            <View className="flex-row items-center gap-1">
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: STABILITY_COLOR[stability],
                }}
              />
              <Text
                className="text-xs font-medium"
                style={{ color: STABILITY_COLOR[stability] }}
              >
                {STABILITY_LABEL[stability]}
              </Text>
            </View>
            {running && (
              <Text className="text-xs text-muted-foreground font-mono">{elapsed}</Text>
            )}
          </View>
        </View>

        {/* 四项统计 */}
        <View className="flex-row mt-3 pt-3 border-t border-border">
          {[
            { label: '平均', value: stats.average ?? '--', unit: 'ms', color: '#1D2129' },
            { label: '最小', value: stats.min ?? '--', unit: 'ms', color: '#1D2129' },
            { label: '最大', value: stats.max ?? '--', unit: 'ms', color: '#D46B08' },
            { label: '丢包', value: stats.lossRate, unit: '%', color: '#D4380D' },
          ].map((item, index) => (
            <View
              key={item.label}
              className="flex-1"
              style={index > 0 ? { borderLeftWidth: 0.5, borderLeftColor: '#E5E6EB', paddingLeft: 10 } : undefined}
            >
              <Text className="text-xs text-muted-foreground">{item.label}</Text>
              <View className="flex-row items-baseline gap-0.5 mt-0.5">
                <Text className="text-base font-medium" style={{ color: item.color }}>
                  {item.value}
                </Text>
                {item.value !== '--' && (
                  <Text className="text-xs text-muted-foreground">{item.unit}</Text>
                )}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* 延迟走势 */}
      <View className="mx-4 mt-2 bg-card border border-border rounded-lg p-3">
        <View className="flex-row items-center justify-between mb-1">
          <Text className="text-xs font-semibold text-muted-foreground">延迟走势</Text>
          <Text className="text-xs text-muted-foreground font-mono">
            最近 {samples.length} 次
          </Text>
        </View>
        <LatencyChart samples={samples} />
      </View>

      {/* 包统计 */}
      <View className="mx-4 mt-2 flex-row bg-muted rounded-lg px-3 py-2">
        {[
          { label: '已发', value: stats.sent },
          { label: '收到', value: stats.received },
          { label: '丢失', value: stats.lost },
          { label: '间隔', value: '1s' },
        ].map((item, index) => (
          <View
            key={item.label}
            className="flex-1 items-center"
            style={index > 0 ? { borderLeftWidth: 0.5, borderLeftColor: '#C9CDD4' } : undefined}
          >
            <Text className="text-xs text-muted-foreground">{item.label}</Text>
            <Text className="text-sm font-medium text-foreground font-mono mt-0.5">
              {item.value}
            </Text>
          </View>
        ))}
      </View>

      {/* 署名信息：置于页面底部空白区 */}
      <View className="flex-1 justify-end items-center pb-4">
        <Text className="text-xs text-muted-foreground">开发者：梦非常浪漫</Text>
        <Text className="text-xs text-muted-foreground mt-1">邮箱：12031050@qq.com</Text>
      </View>
    </View>
  );
}
