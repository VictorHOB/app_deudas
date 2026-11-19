import type { ReviewColors } from './palettes';

export const FontSize = { screen: 24, section: 18, body: 16, secondary: 14, label: 13, amount: 30 } as const;

// Los separadores de superficies son decorativos; los controles conservan el borde original.
export function surfaceBorder(colors: ReviewColors) {
  return `${colors.border}40`;
}
