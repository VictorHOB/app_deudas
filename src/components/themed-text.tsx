import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Typography } from '@/constants/visual-tokens';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  const color = themeColor ?? (type === 'link' || type === 'linkPrimary' ? 'accent' : 'text');
  return <Text style={[{ color: theme[color] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    ...Typography.secondary,
    fontWeight: 500,
  },
  smallBold: {
    ...Typography.secondary,
    fontWeight: 700,
  },
  default: {
    ...Typography.body,
    fontWeight: 500,
  },
  title: {
    ...Typography.screen,
  },
  subtitle: {
    ...Typography.section,
  },
  link: {
    ...Typography.secondary,
  },
  linkPrimary: {
    ...Typography.secondary,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    ...Typography.label,
  },
});
