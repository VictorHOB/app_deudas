export type ReviewColors = {
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  text: string;
  textSecondary: string;
  accent: string;
  border: string;
  income: string;
  expense: string;
};

export const semanticPalette: { name: string; light: ReviewColors; dark: ReviewColors } = {
    name: 'Semántica',
    light: {
      background: '#F5F7FA', backgroundElement: '#FFFFFF', backgroundSelected: '#EAF0FF',
      text: '#172B45', textSecondary: '#52657C', accent: '#1D4ED8', border: '#75859B',
      income: '#0F766E', expense: '#9A3412',
    },
    dark: {
      background: '#111A29', backgroundElement: '#1A273B', backgroundSelected: '#253B59',
      text: '#E8EFF9', textSecondary: '#B2C2D8', accent: '#93C5FD', border: '#95A6C0',
      income: '#5EEAD4', expense: '#FDBA74',
    },
};

export type FinancialTone = 'neutral' | 'payable' | 'receivable' | 'balance' | 'closed';

export function financialColor(colors: ReviewColors, tone: FinancialTone, amount: number): string {
  if (amount === 0) return colors.textSecondary;
  if (tone === 'closed') return colors.textSecondary;
  if (tone === 'balance') return amount > 0 ? colors.income : colors.expense;
  if (tone === 'payable') return colors.expense;
  if (tone === 'receivable') return colors.income;
  return amount < 0 ? colors.expense : colors.text;
}

export function contrastRatio(first: string, second: string): number {
  function luminance(hex: string): number {
    const channels = [1, 3, 5].map((offset) => {
      const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
