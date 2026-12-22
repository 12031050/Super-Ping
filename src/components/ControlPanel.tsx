/**
 * 控制面板 - IP输入、端口配置、颜色图例、开始/停止/保存按钮
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { Play, Square, Save, ChevronDown, ChevronUp } from '@/components/icons';

/** 默认探测端口 */
export const DEFAULT_PORTS = [80, 443, 22, 8080, 8443, 8888];

interface ControlPanelProps {
  ipPrefix: string;
  onIpChange: (v: string) => void;
  ports: number[];
  onPortsChange: (ports: number[]) => void;
  scanning: boolean;
  onStart: () => void;
  onStop: () => void;
  onSave: () => void;
}

const COLOR_LEGEND = [
  { color: '#32D74B', label: '<50ms' },
  { color: '#FFD60A', label: '50-100ms' },
  { color: '#8E8E93', label: '>100ms' },
  { color: '#C7C7CC', label: '无响应' },
];

export default function ControlPanel({
  ipPrefix,
  onIpChange,
  ports,
  onPortsChange,
  scanning,
  onStart,
  onStop,
  onSave,
}: ControlPanelProps) {
  const [portExpanded, setPortExpanded] = useState(false);
  const [portInput, setPortInput] = useState(ports.join(', '));
  const [portError, setPortError] = useState('');

  const handlePortBlur = () => {
    // 解析用户输入，支持逗号/空格/分号分隔
    const parts = portInput.split(/[,;\s]+/).filter(Boolean);
    const parsed: number[] = [];
    for (const p of parts) {
      const n = parseInt(p, 10);
      if (isNaN(n) || n < 1 || n > 65535) {
        setPortError(`端口 "${p}" 无效，范围 1-65535`);
        return;
      }
      parsed.push(n);
    }
    if (parsed.length === 0) {
      setPortError('至少需要一个端口');
      return;
    }
    setPortError('');
    // 去重
    onPortsChange([...new Set(parsed)]);
    setPortInput([...new Set(parsed)].join(', '));
  };

  const resetPorts = () => {
    onPortsChange(DEFAULT_PORTS);
    setPortInput(DEFAULT_PORTS.join(', '));
    setPortError('');
  };

  return (
    <View className="bg-card border-b border-border px-4 pt-2 pb-2 gap-1.5">
      {/* IP地址段输入 */}
      <View>
        <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          IP 地址段
        </Text>
        <View className="flex-row items-center gap-2">
          <TextInput
            className="flex-1 bg-secondary border border-border rounded px-3 py-1 text-sm text-foreground font-mono"
            value={ipPrefix}
            onChangeText={onIpChange}
            placeholder="例如：192.168.1"
            placeholderTextColor="#C7C7CC"
            editable={!scanning}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numeric"
            returnKeyType="done"
          />
          <Text className="text-sm text-muted-foreground font-mono">.0 ~ .255</Text>
        </View>
      </View>

      {/* 端口配置（可折叠） */}
      <View>
        <Pressable
          className="flex-row items-center justify-between active:opacity-70 py-0.5"
          onPress={() => setPortExpanded((v) => !v)}
        >
          <Text className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            探测端口
          </Text>
          <View className="flex-row items-center gap-1">
            <Text className="text-xs text-muted-foreground font-mono">
              {ports.slice(0, 4).join(', ')}{ports.length > 4 ? ` +${ports.length - 4}` : ''}
            </Text>
            {portExpanded
              ? <ChevronUp size={14} color="#8E8E93" />
              : <ChevronDown size={14} color="#8E8E93" />}
          </View>
        </Pressable>

        {portExpanded && (
          <View className="gap-1">
            <TextInput
              className="bg-secondary border border-border rounded px-3 py-1 text-sm text-foreground font-mono"
              value={portInput}
              onChangeText={setPortInput}
              onBlur={handlePortBlur}
              placeholder="如：80, 443, 22, 8080"
              placeholderTextColor="#C7C7CC"
              editable={!scanning}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numeric"
              returnKeyType="done"
              onSubmitEditing={handlePortBlur}
            />
            {portError ? (
              <Text className="text-xs text-destructive">{portError}</Text>
            ) : (
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-muted-foreground">
                  用逗号或空格分隔，范围 1-65535
                </Text>
                <Pressable onPress={resetPorts} className="active:opacity-60">
                  <Text className="text-xs" style={{ color: '#165DFF' }}>恢复默认</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </View>

      {/* 颜色图例 */}
      <View className="flex-row flex-wrap gap-x-4">
        {COLOR_LEGEND.map((item) => (
          <View key={item.label} className="flex-row items-center gap-1">
            <View
              style={{
                width: 12,
                height: 12,
                backgroundColor: item.color,
                borderRadius: 3,
                borderWidth: 1,
                borderColor: 'rgba(0,0,0,0.1)',
              }}
            />
            <Text className="text-xs text-muted-foreground">{item.label}</Text>
          </View>
        ))}
      </View>

      {/* 操作按钮 */}
      <View className="flex-row gap-2">
        {!scanning ? (
          <Pressable
            className="flex-1 flex-row items-center justify-center gap-2 bg-primary rounded py-1.5 active:opacity-80"
            onPress={onStart}
          >
            <Play size={16} color="#fff" />
            <Text className="text-sm font-semibold text-primary-foreground">开始扫描</Text>
          </Pressable>
        ) : (
          <Pressable
            className="flex-1 flex-row items-center justify-center gap-2 rounded py-1.5 active:opacity-80"
            style={{ backgroundColor: '#FF3B30' }}
            onPress={onStop}
          >
            <Square size={16} color="#fff" />
            <Text className="text-sm font-semibold text-white">停止扫描</Text>
          </Pressable>
        )}
        <Pressable
          className="flex-row items-center justify-center gap-1 bg-secondary border border-border rounded px-4 py-1.5 active:opacity-70"
          onPress={onSave}
          disabled={scanning}
        >
          <Save size={16} color="#165DFF" />
          <Text className="text-sm font-semibold" style={{ color: '#165DFF' }}>保存</Text>
        </Pressable>
      </View>
    </View>
  );
}
