/**
 * 底部状态栏 - 显示本机IP、扫描状态、扫描时间、用时、在线主机数
 */
import React from 'react';
import { View, Text } from 'react-native';

interface StatusBarProps {
  localIp: string;
  localMac?: string;
  startTime: string;
  endTime: string;
  elapsed: string;
  onlineCount: number;
  totalScanned: number;
  /** 是否正在扫描：红框位置在扫描中显示「扫描中」状态 */
  scanning?: boolean;
}

export default function ScanStatusBar({
  localIp,
  localMac = '',
  startTime,
  endTime,
  elapsed,
  onlineCount,
  totalScanned,
  scanning = false,
}: StatusBarProps) {
  return (
    <View
      style={{ backgroundColor: '#1D2129' }}
      className="px-3 py-2 gap-1"
    >
      {/* 第一行：本机IP + 本机MAC + 在线主机数 */}
      <View className="flex-row justify-between items-center">
        <View className="flex-row items-center" style={{ gap: 10 }}>
          <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
            本机IP：<Text style={{ color: '#E8F3FF' }}>{localIp || '--'}</Text>
          </Text>
          <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
            MAC：<Text style={{ color: '#6FA8FF' }}>{localMac || '--'}</Text>
          </Text>
        </View>
        <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
          在线：<Text style={{ color: '#32D74B' }}>{onlineCount}</Text>
          <Text> / {totalScanned}</Text>
        </Text>
      </View>
      {/* 第二行：开始 / 扫描中或结束 / 用时 */}
      <View className="flex-row justify-between items-center">
        <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
          开始：<Text style={{ color: '#E8F3FF' }}>{startTime || '--'}</Text>
        </Text>
        {/* 红框位置：扫描中显示蓝色状态点 + 「扫描中」，结束后显示结束时间 */}
        {scanning ? (
          <View className="flex-row items-center gap-1">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#165DFF' }} />
            <Text className="text-xs font-mono" style={{ color: '#6FA8FF' }}>扫描中</Text>
          </View>
        ) : (
          <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
            结束：<Text style={{ color: '#E8F3FF' }}>{endTime || '--'}</Text>
          </Text>
        )}
        <Text className="text-xs font-mono" style={{ color: '#86909C' }}>
          用时：<Text style={{ color: '#FFD60A' }}>{elapsed || '--'}</Text>
        </Text>
      </View>
    </View>
  );
}
