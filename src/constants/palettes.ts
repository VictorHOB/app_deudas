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
  /** Texto sobre un relleno de acento (botón primario). */
  onAccent: string;
  /** Solo errores y acciones destructivas; nunca dinero. */
  danger: string;
  dangerSurface: string;
  /** Capa sutil de hover/pulsación para filas y controles transparentes. */
  hover: string;
};

export const semanticPalette: { name: string; light: ReviewColors; dark: ReviewColors } = {
    name: 'Semántica',
    // Claro (auditoría unslop 06/12): neutros con tinte cálido de papel; el texto sigue en «tinta azul».
    // Contraste medido: texto 12,9 · secundario 6,4 · ingreso 4,9 · borde 3,3 (sobre el fondo).
    light: {
      background: '#F6F3EC', backgroundElement: '#FFFDF8', backgroundSelected: '#EAF0FF',
      text: '#172B45', textSecondary: '#5E584E', accent: '#1D4ED8', border: '#8C8478',
      income: '#0F766E', expense: '#9A3412',
      onAccent: '#FFFFFF', danger: '#B91C1C', dangerSurface: '#FEE2E2', hover: '#172B4512',
    },
    dark: {
      background: '#111A29', backgroundElement: '#1A273B', backgroundSelected: '#253B59',
      text: '#E8EFF9', textSecondary: '#B2C2D8', accent: '#93C5FD', border: '#95A6C0',
      income: '#5EEAD4', expense: '#FDBA74',
      onAccent: '#0B1B33', danger: '#FCA5A5', dangerSurface: '#3B1D24', hover: '#E8EFF917',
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

/**
 * Tono de cada universo (pestaña). Solo pinta la pestaña activa y la cabecera:
 * nunca botones, importes ni estados, para no chocar con verde/naranja del dinero.
 */
export type Universe = 'home' | 'people' | 'movements';
export const universePalette: Record<'light' | 'dark', Record<Universe, { tone: string; onTone: string; soft: string }>> = {
  light: {
    home: { tone: '#1D4ED8', onTone: '#FFFFFF', soft: '#DBEAFE' },
    people: { tone: '#6D28D9', onTone: '#FFFFFF', soft: '#EDE9FE' },
    movements: { tone: '#BE185D', onTone: '#FFFFFF', soft: '#FCE7F3' },
  },
  dark: {
    home: { tone: '#93C5FD', onTone: '#0B1B33', soft: '#1E3A5F' },
    people: { tone: '#C4B5FD', onTone: '#1E1038', soft: '#33275A' },
    movements: { tone: '#F9A8D4', onTone: '#3A0A22', soft: '#4A2038' },
  },
};
