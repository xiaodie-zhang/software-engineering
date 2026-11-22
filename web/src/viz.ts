// 车手分类序列色：固定顺序（按 dataviz 校验过的深色色板），不要循环复用。
export const SERIES_COLORS = [
  '#3987e5', // blue
  '#d95926', // orange
  '#199e70', // aqua
  '#c98500', // yellow
  '#d55181', // magenta
  '#0ca30c', // green
];

// 语义色（始终配文字/图标，不用作普通序列色）
export const FASTEST_PURPLE = '#b14bff';
export const PB_GREEN = '#00c853';
export const CAUTION_AMBER = '#f5b301';

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}
