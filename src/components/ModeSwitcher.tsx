/**
 * 模式切换卡 - 分段控件（Segmented Control）
 * 单 PING（单目标持续探测） / 群 PING（网段批量扫描）
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

export type PingMode = 'single' | 'group';

interface ModeSwitcherProps {
  mode: PingMode;
  onChange: (mode: PingMode) => void;
  /** 扫描进行中时禁止切换 */
  disabled?: boolean;
}

const OPTIONS: { key: PingMode; label: string }[] = [
  { key: 'single', label: '单 PING' },
  { key: 'group', label: '群 PING' },
];

export default function ModeSwitcher({ mode, onChange, disabled = false }: ModeSwitcherProps) {
  return (
    <View className="bg-card border border-border rounded-lg p-0.5 flex-row gap-1 mx-4">
      {OPTIONS.map((option) => {
        const active = mode === option.key;
        return (
          <Pressable
            key={option.key}
            className="flex-1 items-center justify-center py-1 rounded-md active:opacity-70"
            onPress={() => !disabled && onChange(option.key)}
            style={{
              backgroundColor: active ? '#165DFF' : 'transparent',
              opacity: disabled && !active ? 0.5 : 1,
            }}
          >
            <Text
              className="text-sm font-medium"
              style={{ color: active ? '#FFFFFF' : '#86909C' }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
