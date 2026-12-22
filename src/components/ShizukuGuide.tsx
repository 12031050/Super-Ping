/**
 * Shizuku 分步引导弹窗
 *
 * 群 PING 页面 Tab 栏右侧一个小入口点开它。按四态给出明确动作：
 * - notInstalled: 下载 Shizuku
 * - notRunning: 打开 Shizuku（无线调试启动，免电脑）
 * - needPermission: 一键授权
 * - ready: 提示已就绪
 * 关掉弹窗不影响扫描，想看 MAC 时再点开即可。
 */
import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { ShizukuState } from '@/lib/arpScanner';

const SHIZUKU_DOWNLOAD = 'https://github.com/RikkaApps/Shizuku/releases/latest';

interface ShizukuGuideProps {
  visible: boolean;
  onClose: () => void;
  state: ShizukuState;
  onAuthorize: () => void;
  onOpenShizuku: () => void;
  onOpenDevOptions: () => void;
}

export default function ShizukuGuide({
  visible,
  onClose,
  state,
  onAuthorize,
  onOpenShizuku,
  onOpenDevOptions,
}: ShizukuGuideProps) {
  const [showSteps, setShowSteps] = useState(true);

  const ORANGE = '#D46B08';

  const config = (() => {
    switch (state) {
      case 'notInstalled':
        return {
          title: '第 1 步：安装 Shizuku',
          desc: '装了它才能显示真实 MAC 地址',
          action: '去下载',
          onPress: () => Linking.openURL(SHIZUKU_DOWNLOAD),
        };
      case 'notRunning':
        return {
          title: '第 2 步：启动 Shizuku',
          desc: '推荐无线调试，以后重启不用连电脑',
          action: '打开 Shizuku',
          onPress: onOpenShizuku,
        };
      case 'needPermission':
        return {
          title: '第 3 步：授权 MAC 读取',
          desc: '授权后扫描即可显示设备 MAC',
          action: '去授权',
          onPress: onAuthorize,
        };
      default:
        return {
          title: 'Shizuku 已就绪',
          desc: '再扫描一次即可显示设备 MAC 地址',
          action: null,
          onPress: () => {},
        };
    }
  })();

  const hasSteps = state === 'notRunning' || state === 'notInstalled';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        className="flex-1 justify-center items-center"
        style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
        onPress={onClose}
      >
        {/* 阻止点卡片内部时关闭 */}
        <Pressable onPress={() => {}}>
          <View
            className="bg-card rounded-2xl mx-6"
            style={{ width: 320, maxWidth: '100%' }}
          >
            {/* 标题栏 */}
            <View className="flex-row items-center justify-between px-4 pt-4 pb-2">
              <Text className="text-base font-bold text-foreground">显示真实 MAC 地址</Text>
              <Pressable
                onPress={onClose}
                className="active:opacity-70"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text className="text-xl text-muted-foreground">×</Text>
              </Pressable>
            </View>

            <ScrollView className="px-4 pb-4">
              {/* 分步引导卡 */}
              <View
                className="rounded-md px-3 py-2.5"
                style={{
                  backgroundColor: 'rgba(255,152,0,0.10)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,152,0,0.35)',
                }}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-1">
                    <Text className="text-sm font-medium" style={{ color: ORANGE }}>
                      {config.title}
                    </Text>
                    <Text className="text-xs mt-0.5" style={{ color: ORANGE, opacity: 0.85 }}>
                      {config.desc}
                    </Text>
                  </View>
                  {config.action ? (
                    <Pressable onPress={config.onPress} className="ml-2 active:opacity-70">
                      <Text className="text-xs font-semibold" style={{ color: ORANGE }}>
                        {config.action} ›
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* 无线调试步骤展开 */}
                {hasSteps ? (
                  <View className="mt-2">
                    <Pressable onPress={() => setShowSteps((v) => !v)} className="active:opacity-70">
                      <Text className="text-xs" style={{ color: ORANGE }}>
                        {showSteps ? '收起步骤 ▲' : '无线调试免电脑教程 ▼'}
                      </Text>
                    </Pressable>
                    {showSteps ? (
                      <View className="mt-1.5 gap-1">
                        <Text className="text-xs leading-5" style={{ color: ORANGE, opacity: 0.9 }}>
                          1. 系统设置 → 通知样式改为「Android」（否则看不到配对码）
                        </Text>
                        <Text className="text-xs leading-5" style={{ color: ORANGE, opacity: 0.9 }}>
                          2. 开发者选项 → 开「USB调试」和「USB调试（安全设置）」
                        </Text>
                        <Text className="text-xs leading-5" style={{ color: ORANGE, opacity: 0.9 }}>
                          3. 开发者选项 → 无线调试 → 与 Shizuku 配对并启动
                        </Text>
                        <Pressable onPress={onOpenDevOptions} className="mt-1 active:opacity-70">
                          <Text className="text-xs font-medium" style={{ color: ORANGE }}>
                            打开开发者选项 ›
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>

              <Text className="text-[11px] text-muted-foreground mt-3 leading-4">
                关掉这个窗口不影响扫描，IP / 在线 / 延迟照常显示。想显示 MAC 时再点开即可。
              </Text>
            </ScrollView>

            {/* 底部关闭按钮 */}
            <Pressable
              className="bg-primary rounded-lg py-2.5 items-center mx-4 mb-4 active:opacity-80"
              onPress={onClose}
            >
              <Text className="text-sm font-semibold text-primary-foreground">知道了，关闭</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
