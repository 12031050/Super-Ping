/**
 * 表单视图 - IP列表，显示IP、MAC、状态、延迟
 */
import React, { memo } from 'react';
import { View, Text, FlatList } from 'react-native';
import { HostResult, getStatusColor, getStatusLabel } from '@/lib/pingScanner';

interface ListViewProps {
  results: HostResult[];
}

const ListItem = memo(function ListItem({ item }: { item: HostResult }) {
  const color = getStatusColor(item.status);
  const isActive = item.status !== 'idle';

  return (
    <View
      className="flex-row items-center px-3 py-2 border-b border-border"
      style={{ backgroundColor: item.status === 'online' || item.status === 'slow' ? '#F8FFF9' : undefined }}
    >
      {/* 状态色块 */}
      <View
        style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color, marginRight: 8 }}
      />
      {/* IP地址 */}
      <Text
        className="text-sm font-mono"
        style={{ width: 130, color: isActive ? '#1D2129' : '#8E8E93', fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
      >
        {item.ip}
      </Text>
      {/* MAC地址 */}
      <Text
        className="text-xs"
        style={{ flex: 1, color: '#8E8E93', fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
      >
        {item.mac}
      </Text>
      {/* 状态/延迟 */}
      <Text
        className="text-xs font-mono"
        style={{ width: 64, textAlign: 'right', color: color, fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
      >
        {getStatusLabel(item)}
      </Text>
    </View>
  );
});

export default function ListView({ results }: ListViewProps) {
  return (
    <View className="flex-1">
      {/* 表头 */}
      <View className="flex-row items-center px-3 py-2 bg-secondary border-b border-border">
        <View style={{ width: 18 }} />
        <Text className="text-xs font-semibold text-muted-foreground" style={{ width: 130 }}>
          IP地址
        </Text>
        <Text className="text-xs font-semibold text-muted-foreground flex-1">MAC地址</Text>
        <Text className="text-xs font-semibold text-muted-foreground" style={{ width: 64, textAlign: 'right' }}>
          状态
        </Text>
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => String(item.index)}
        renderItem={({ item }) => <ListItem item={item} />}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        initialNumToRender={30}
        maxToRenderPerBatch={30}
        windowSize={10}
      />
    </View>
  );
}
