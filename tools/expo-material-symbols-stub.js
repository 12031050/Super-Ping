/**
 * `@expo-google-fonts/material-symbols` 的轻量替身
 *
 * 背景：原包的 index.js 使用静态 require 引入了 14 个 Material Symbols 字体文件
 * （100Thin ~ 700Bold × filled/非 filled，约 16.45MB）。
 * expo-symbols 的 SymbolView.js 只需从中导入 useFonts，
 * Metro 无 tree-shaking 能力，于是整套字体被打包进 APK。
 *
 * 本项目未使用任何 Material Symbols 图标（图标已改为 react-native-svg 自绘），
 * 因此这里只保留 API 形状，不引入任何字体资源。
 *
 * 由 metro.config.js 的 resolver.resolveRequest 定向到本文件。
 */

/** 字体加载钩子：原实现会 loadAsync 全部字重，这里直接返回未加载 */
export function useFonts(map) {
  return [false, null];
}

export const MaterialSymbols_100Thin = 'MaterialSymbols_100Thin';
export const MaterialSymbols_200ExtraLight = 'MaterialSymbols_200ExtraLight';
export const MaterialSymbols_300Light = 'MaterialSymbols_300Light';
export const MaterialSymbols_400Regular = 'MaterialSymbols_400Regular';
export const MaterialSymbols_500Medium = 'MaterialSymbols_500Medium';
export const MaterialSymbols_600SemiBold = 'MaterialSymbols_600SemiBold';
export const MaterialSymbols_700Bold = 'MaterialSymbols_700Bold';
export const MaterialSymbols_100Thin_Filled = 'MaterialSymbols_100Thin_Filled';
export const MaterialSymbols_200ExtraLight_Filled = 'MaterialSymbols_200ExtraLight_Filled';
export const MaterialSymbols_300Light_Filled = 'MaterialSymbols_300Light_Filled';
export const MaterialSymbols_400Regular_Filled = 'MaterialSymbols_400Regular_Filled';
export const MaterialSymbols_500Medium_Filled = 'MaterialSymbols_500Medium_Filled';
export const MaterialSymbols_600SemiBold_Filled = 'MaterialSymbols_600SemiBold_Filled';
export const MaterialSymbols_700Bold_Filled = 'MaterialSymbols_700Bold_Filled';

export const __metadata__ = {};
