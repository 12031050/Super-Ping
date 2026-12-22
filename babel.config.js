module.exports = {
  presets: [
    [
      'miaoda-expo-devkit/babel-preset',
      {
        excludePaths: ['src/components/ui'],
        // 关闭 lucide 字体生成：图标已改用 react-native-svg 自绘（src/components/icons.tsx）。
        // 开启时该插件会为每个引用的图标生成约 1.4MB 的 ttf，本项目 8 个图标曾产生 16.45MB 资源。
        lucide: false,
      },
    ],
  ],
};
