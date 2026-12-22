/**
 * 图形视图 - 16列网格平均拉伸铺满容器，每格代表一个IP (.0-.255)
 * 颜色根据PING延迟实时更新
 *
 * 格子宽度铺满整行；高度按屏幕剩余空间自适应，保证 16 行 256 格尽量一屏看全。
 */
import React, { memo } from 'react';
import { View, Text, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { HostResult, getStatusColor } from '@/lib/pingScanner';

interface GridViewProps {
  results: HostResult[];
  onCellPress?: (result: HostResult) => void;
}

/** 每行格子数与格子间距 */
const COLS = 16;
const GAP = 2;
const ROWS = 16;
/** 顶部各区块（顶栏/模式卡/控制面板/指标条/Tab/图例/底部状态栏）预留高度 */
const CHROME_HEIGHT = 360;

const GridCell = memo(function GridCell({
  result,
  width,
  height,
  fontSize,
  onPress,
}: {
  result: HostResult;
  width: number;
  height: number;
  fontSize: number;
  onPress?: () => void;
}) {
  const color = getStatusColor(result.status);
  return (
    <Pressable
      onPress={onPress}
      style={{
        width,
        height,
        backgroundColor: color,
        borderRadius: 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontSize,
          fontWeight: '600',
          color: result.status === 'idle' || result.status === 'timeout' ? '#8E8E93' : '#1D2129',
          fontVariant: ['tabular-nums'],
        }}
        numberOfLines={1}
      >
        {result.index}
      </Text>
    </Pressable>
  );
});

export default function GridView({ results, onCellPress }: GridViewProps) {
  const { width, height: screenHeight } = useWindowDimensions();
  // 容器宽度 = 屏宽 - 左右内边距；单格宽度 = (容器宽 - 15个间距) / 16
  // 16 格 + 15 间距刚好铺满整行，居中不留白
  const containerWidth = width - 24;
  const cellWidth = (containerWidth - (COLS - 1) * GAP) / COLS;

  // 高度：把屏幕剩余空间均分给 16 行，上限不超过格宽（避免拉成过高矩形）
  const availableH = Math.max(ROWS * 22, screenHeight - CHROME_HEIGHT - 40);
  const cellHeight = Math.min(cellWidth, Math.floor((availableH - (ROWS - 1) * GAP) / ROWS));
  const fontSize = cellWidth >= 26 ? 12 : cellWidth >= 18 ? 10 : 8;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      showsVerticalScrollIndicator={false}
    >
      <View className="px-3 pt-1.5">
        {/* 自动换行：每行 16 格，宽度铺满；高度自适应让 16 行尽量一屏看全 */}
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: GAP,
          }}
        >
          {results.map((result) => (
            <GridCell
              key={result.index}
              result={result}
              width={cellWidth}
              height={cellHeight}
              fontSize={fontSize}
              onPress={() => onCellPress?.(result)}
            />
          ))}
        </View>

        {/* 图例（扫描中状态已移到底部状态栏，这里只保留颜色分类） */}
        <View className="flex-row flex-wrap gap-3 mt-2 px-1 pb-2">
          {[
            { color: '#32D74B', label: '<50ms 在线' },
            { color: '#FFD60A', label: '50-100ms' },
            { color: '#8E8E93', label: '>100ms 慢' },
            { color: '#C7C7CC', label: '无响应' },
          ].map((item) => (
            <View key={item.label} className="flex-row items-center gap-1">
              <View
                style={{ width: 12, height: 12, backgroundColor: item.color, borderRadius: 2 }}
              />
              <Text className="text-xs text-muted-foreground">{item.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
