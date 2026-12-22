/**
 * 延迟走势曲线 - 基于 react-native-svg 绘制
 * 展示最近 60 次探测的延迟变化，丢失包标记为底部红点
 */
import React, { memo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { ProbeSample } from '@/lib/singlePing';

interface LatencyChartProps {
  samples: ProbeSample[];
  /** 图表高度（px） */
  height?: number;
  /** 纵轴上限（ms），超出则截断 */
  maxLatency?: number;
}

/** 阈值参考线：50ms 绿 / 100ms 橙 */
const THRESHOLDS = [
  { value: 50, color: '#32D74B', label: '50' },
  { value: 100, color: '#FFD60A', label: '100' },
];

const CHART_PADDING_LEFT = 26;
const CHART_PADDING_RIGHT = 6;
const CHART_PADDING_TOP = 8;
const CHART_PADDING_BOTTOM = 14;

function LatencyChart({ samples, height = 120, maxLatency = 200 }: LatencyChartProps) {
  const width = 320;
  const plotWidth = width - CHART_PADDING_LEFT - CHART_PADDING_RIGHT;
  const plotHeight = height - CHART_PADDING_TOP - CHART_PADDING_BOTTOM;

  if (samples.length === 0) {
    return (
      <View
        className="items-center justify-center bg-muted rounded-lg"
        style={{ height, width: '100%' }}
      >
        <Text className="text-xs text-muted-foreground">等待首次探测结果...</Text>
      </View>
    );
  }

  const stepX = samples.length > 1 ? plotWidth / (samples.length - 1) : 0;
  const toY = (latency: number) =>
    CHART_PADDING_TOP + plotHeight - Math.min(latency / maxLatency, 1) * plotHeight;

  // 构造连续折线：丢包点断开，不做插值
  const paths: string[] = [];
  let currentPath = '';
  samples.forEach((sample, index) => {
    const x = CHART_PADDING_LEFT + index * stepX;
    if (sample.latency === null) {
      if (currentPath) {
        paths.push(currentPath);
        currentPath = '';
      }
      return;
    }
    const y = toY(sample.latency);
    currentPath += `${currentPath ? ' L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  if (currentPath) paths.push(currentPath);

  // 丢包点
  const lostPoints = samples
    .map((sample, index) => ({ sample, index }))
    .filter((item) => item.sample.latency === null);

  // 末点高亮
  const lastValid = samples.reduce(
    (acc, sample, index) => (sample.latency !== null ? { sample, index } : acc),
    { sample: null as ProbeSample | null, index: -1 },
  );

  return (
    <View style={{ width: '100%' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* 阈值参考线 */}
        {THRESHOLDS.map((threshold) => {
          const y = toY(threshold.value);
          if (y < CHART_PADDING_TOP || y > CHART_PADDING_TOP + plotHeight) return null;
          return (
            <React.Fragment key={threshold.value}>
              <Line
                x1={CHART_PADDING_LEFT}
                y1={y}
                x2={width - CHART_PADDING_RIGHT}
                y2={y}
                stroke={threshold.color}
                strokeWidth={0.5}
                strokeDasharray="3 3"
                opacity={0.5}
              />
              <SvgText
                x={CHART_PADDING_LEFT - 4}
                y={y + 3}
                fontSize={9}
                fill="#86909C"
                textAnchor="end"
              >
                {threshold.label}
              </SvgText>
            </React.Fragment>
          );
        })}

        {/* 基线 */}
        <Line
          x1={CHART_PADDING_LEFT}
          y1={CHART_PADDING_TOP + plotHeight}
          x2={width - CHART_PADDING_RIGHT}
          y2={CHART_PADDING_TOP + plotHeight}
          stroke="#8E8E93"
          strokeWidth={0.5}
          opacity={0.4}
        />

        {/* 延迟折线 */}
        {paths.map((path, index) => (
          <Path
            key={index}
            d={path}
            stroke="#165DFF"
            strokeWidth={1.5}
            fill="none"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {/* 丢包标记 */}
        {lostPoints.map(({ index }) => (
          <Circle
            key={`lost-${index}`}
            cx={CHART_PADDING_LEFT + index * stepX}
            cy={CHART_PADDING_TOP + plotHeight}
            r={2.5}
            fill="#FF3B30"
          />
        ))}

        {/* 末点 */}
        {lastValid.sample && (
          <Circle
            cx={CHART_PADDING_LEFT + lastValid.index * stepX}
            cy={toY(lastValid.sample.latency as number)}
            r={3}
            fill="#165DFF"
          />
        )}
      </Svg>

      {/* 横轴刻度 */}
      <View className="flex-row justify-between px-1 mt-1">
        <Text className="text-xs text-muted-foreground">60 次前</Text>
        <Text className="text-xs text-muted-foreground">最近 1 分钟</Text>
      </View>
    </View>
  );
}

export default memo(LatencyChart);
