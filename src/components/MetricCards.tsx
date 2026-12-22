/**
 * 指标条 - 在线设备 / 已扫描 / 耗时
 *
 * 三张指标卡压缩成一条细长状态条（高度约为原来的 1/5），字仍保持可读：
 * - 扫描中：整条进入蓝色激活态（半透明蓝底 + 蓝边框 + 呼吸点）
 * - 有在线设备：在线数字转绿
 * - 底部 2px 进度条随扫描进度推进
 */
import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { formatElapsed } from '@/lib/format';

const BLUE = '#165DFF';
const GREEN = '#32D74B';
const GRAY = '#8E8E93';
const MUTED = '#86909C';

interface MetricCardsProps {
  /** 有响应的设备数 */
  onlineCount: number;
  /** 已完成扫描的 IP 数 */
  scannedCount: number;
  /** 网段总 IP 数（256） */
  totalCount: number;
  /** 已耗时（毫秒） */
  elapsedMs: number;
  /** 是否正在扫描 */
  scanning: boolean;
  /** 本轮扫描是否已经启动过（用于区分「未开始」与「已完成」） */
  started: boolean;
}

/** 扫描中的呼吸指示点 */
function usePulse(active: boolean): Animated.Value {
  const value = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      value.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, {
          toValue: 0.25,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, value]);

  return value;
}

/** 长条中的一段指标 */
const MetricItem = memo(function MetricItem({
  label,
  value,
  accent,
  showPulse,
  pulse,
  divider,
}: {
  label: string;
  value: string;
  accent: string;
  showPulse: boolean;
  pulse: Animated.Value;
  divider: boolean;
}) {
  return (
    <View
      className="flex-1 flex-row items-center gap-1"
      style={{
        paddingHorizontal: 5,
        borderLeftWidth: divider ? 1 : 0,
        borderLeftColor: 'rgba(142, 142, 147, 0.22)',
      }}
    >
      {showPulse ? (
        <Animated.View
          style={{
            width: 5,
            height: 5,
            borderRadius: 3,
            backgroundColor: BLUE,
            opacity: pulse,
          }}
        />
      ) : null}
      <Text className="text-[10px]" style={{ color: MUTED }} numberOfLines={1}>
        {label}
      </Text>
      <Text
        className="text-[12px] font-semibold"
        style={{ color: accent, fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
});

export default function MetricCards({
  onlineCount,
  scannedCount,
  totalCount,
  elapsedMs,
  scanning,
  started,
}: MetricCardsProps) {
  const pulse = usePulse(scanning);

  // 在线设备：有响应即绿；扫描中还没发现设备时保持蓝色；完成仍为 0 则灰
  const onlineAccent = onlineCount > 0 ? GREEN : scanning ? BLUE : GRAY;
  // 已扫描：扫描中蓝色，完成后绿色，未开始灰色
  const scannedAccent = scanning ? BLUE : started ? GREEN : GRAY;
  // 耗时：扫描中蓝色，其余中性
  const elapsedAccent = scanning ? BLUE : started ? MUTED : GRAY;
  const safeTotal = totalCount > 0 ? totalCount : 1;
  const progress = Math.min(1, Math.max(0, scannedCount / safeTotal));

  return (
    <View
      className="mx-4 mb-2 rounded-md"
      style={{
        height: 22,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
        // 不铺底色，只留边框；扫描中的激活态用边框颜色 + 文字颜色体现
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: scanning ? 'rgba(22, 93, 255, 0.55)' : 'rgba(142, 142, 147, 0.45)',
      }}
    >
      <MetricItem
        label="在线"
        value={`${onlineCount}`}
        accent={onlineAccent}
        showPulse={scanning}
        pulse={pulse}
        divider={false}
      />
      <MetricItem
        label="已扫描"
        value={`${scannedCount}/${totalCount}`}
        accent={scannedAccent}
        showPulse={false}
        pulse={pulse}
        divider
      />
      <MetricItem
        label="耗时"
        value={formatElapsed(elapsedMs)}
        accent={elapsedAccent}
        showPulse={false}
        pulse={pulse}
        divider
      />

      {/* 底部进度条 */}
      {started ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 2,
            backgroundColor: 'rgba(142, 142, 147, 0.15)',
          }}
        >
          <View
            style={{
              width: `${Math.round(progress * 100)}%`,
              height: '100%',
              backgroundColor: scannedAccent,
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
