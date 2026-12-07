/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';
import { semanticPalette } from './palettes';
import { Space } from './visual-tokens';

export const Colors = {
  light: semanticPalette.light,
  dark: semanticPalette.dark,
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: Space.hair,
  one: Space.xxs,
  two: Space.xs,
  three: Space.md,
  four: Space.xl,
  five: Space.xxl,
  six: Space.huge,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
/**
 * Distancia del botón flotante «Registrar» al borde inferior. En el teléfono (07/12, a pedido del autor):
 * la mitad del hueco anterior (BottomTabInset + 16), más cerca de la barra de pestañas. En la web estrecha
 * no hay barra abajo y se queda en 16.
 */
export const FloatingBottom = Platform.OS === 'web' ? Space.md : Math.round((BottomTabInset + Space.md) / 2);
export const MaxContentWidth = 800;
