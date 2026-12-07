import type { ReviewColors } from './palettes';
import type { TextStyle } from 'react-native';

export const FontSize = { screen: 24, section: 18, body: 16, secondary: 14, label: 13, amount: 30, amountCompact: 26 } as const;
export const Space = { none: 0, hair: 2, xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, huge: 64 } as const;
export const Radius = { small: 8, control: 10, surface: 16, capsule: 32 } as const;
export const Border = { regular: 1, selected: 2 } as const;
export const ControlSize = { touch: 48, compact: 56, row: 52 } as const;
/**
 * contentWidth: ancho de la cápsula de la cabecera web y de las tarjetas (07/12: antes 1200 el contenido
 * y 800 la cabecera). Un solo eje: los bordes de las tarjetas coinciden con los de la cabecera.
 */
export const Layout = { contentWidth: 800, webHeaderClearance: 104 } as const;
// El feedback conserva las medidas del control: sin escalado ni desplazamientos al pulsar.
export const Interaction = { pressedOpacity: 0.72, disabledOpacity: 0.45, scrim: '#00000066' } as const;

// Familia del sistema y escalado nativo; cada rol comparte tamaño, interlínea y peso.
export const Typography = {
  screen: { fontSize: FontSize.screen, lineHeight: 32, fontWeight: '600' },
  section: { fontSize: FontSize.section, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: FontSize.body, lineHeight: 24 },
  secondary: { fontSize: FontSize.secondary, lineHeight: 20 },
  label: { fontSize: FontSize.label, lineHeight: 18 },
  cardTitle: { fontSize: FontSize.body, lineHeight: 22, fontWeight: '600', includeFontPadding: false },
  amount: { fontSize: FontSize.amount, lineHeight: 38, fontWeight: '600', fontVariant: ['tabular-nums'] },
  amountCompact: { fontSize: FontSize.amountCompact, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'], includeFontPadding: false },
  value: { fontSize: FontSize.body, lineHeight: 24, fontVariant: ['tabular-nums'] },
  /** Importe dentro de una fila o un recibo: tamaño de texto normal, peso 600, cifras tabulares. */
  figure: { fontSize: FontSize.secondary, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  result: { fontSize: FontSize.screen, lineHeight: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
} as const satisfies Record<string, TextStyle>;

// Los separadores de superficies son decorativos; los controles conservan el borde original.
export function surfaceBorder(colors: ReviewColors) {
  return `${colors.border}40`;
}
