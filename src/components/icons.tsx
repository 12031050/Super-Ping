/**
 * 图标组件 - 基于 react-native-svg 自绘，替代 lucide-react-native
 *
 * 为什么不用 lucide-react-native：
 * 该库在构建时为每个被引用的图标生成一个独立的 ttf 字体文件（约 1.4MB/个），
 * 本项目仅 8 个图标就产生 14 个字体、共 16.45MB 资源体积。
 * 改用 SVG 绘制后图标资源体积为 0，且不依赖字体加载。
 */
import * as React from 'react';
import Svg, { Path, Polygon, Rect } from 'react-native-svg';

export type LucideProps = Omit<
  React.ComponentProps<typeof Svg>,
  'color' | 'strokeWidth' | 'fill'
> & {
  /** 图标尺寸（像素） */
  size?: number | string;
  /** 描边颜色 */
  color?: string;
  /** 描边宽度，默认 2 */
  strokeWidth?: number | string;
  /** lucide 兼容参数：按绝对像素计算描边宽度 */
  absoluteStrokeWidth?: boolean;
};

export type LucideIcon = React.ComponentType<LucideProps>;

type BaseIconProps = LucideProps;

function useSize(size: number | string | undefined): number {
  if (typeof size === 'number') return size;
  if (typeof size === 'string') {
    const parsed = parseFloat(size);
    return Number.isNaN(parsed) ? 24 : parsed;
  }
  return 24;
}

/** 统一的外框：24x24 视窗、圆头圆角描边，与 lucide 视觉一致 */
function IconFrame({
  size,
  color,
  strokeWidth,
  children,
}: BaseIconProps & { children: React.ReactNode }) {
  const dimension = useSize(size);
  const stroke = typeof strokeWidth === 'number' ? strokeWidth : strokeWidth ? parseFloat(strokeWidth) : 2;

  return (
    <Svg
      width={dimension}
      height={dimension}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? '#000000'}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export function Play(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Polygon points="6 3 20 12 6 21 6 3" />
    </IconFrame>
  );
}

export function Square(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Rect x="3" y="3" width="18" height="18" rx="2" />
    </IconFrame>
  );
}

export function Save(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <Path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
      <Path d="M7 3v4a1 1 0 0 0 1 1h7" />
    </IconFrame>
  );
}

export function ChevronDown(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="m6 9 6 6 6-6" />
    </IconFrame>
  );
}

export function ChevronUp(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="m18 15-6-6-6 6" />
    </IconFrame>
  );
}

export function ChevronRight(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="m9 18 6-6-6-6" />
    </IconFrame>
  );
}

export function Check(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="M20 6 9 17l-5-5" />
    </IconFrame>
  );
}

export function X(props: BaseIconProps) {
  return (
    <IconFrame {...props}>
      <Path d="M18 6 6 18" />
      <Path d="m6 6 12 12" />
    </IconFrame>
  );
}

/** 别名，与 lucide-react-native 的导出保持一致 */
export const ChevronDownIcon = ChevronDown;
export const ChevronUpIcon = ChevronUp;
