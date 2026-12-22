const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withDevkit } = require('miaoda-expo-devkit/metro');

const config = getDefaultConfig(__dirname);

const merged = withDevkit(config);

// 关闭 Metro 的磁盘文件缓存
// 原因：Metro 打包时会清理 .metro-cache 下的旧文件，单次删除量易超过批量删除安全阈值导致构建被拦截。
// 注意：必须在 withDevkit 之后设置，withDevkit 会把 cacheStores 重置为默认值。
// release 打包本身就是全量构建，禁用磁盘缓存不影响产物正确性。
merged.cacheStores = [];

// 拦截 @expo-google-fonts/material-symbols，替换为轻量 stub
// 原因：该包 index.js 静态 require 了 14 个 Material Symbols 字体文件（约 16.45MB），
// 而 expo-symbols 的 SymbolView.js 只需用到 useFonts，Metro 无 tree-shaking 能力，
// 导致整套字体被打包进 APK。本项目未使用任何 Material Symbols 图标。
const MATERIAL_SYMBOLS_STUB = path.join(
  __dirname,
  'tools',
  'expo-material-symbols-stub.js',
);

const defaultResolveRequest = merged.resolver.resolveRequest;
merged.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@expo-google-fonts/material-symbols') {
    return { type: 'sourceFile', filePath: MATERIAL_SYMBOLS_STUB };
  }
  return defaultResolveRequest(context, moduleName, platform);
};

module.exports = merged;
