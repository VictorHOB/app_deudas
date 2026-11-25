import { Platform, StyleSheet, Text, View } from 'react-native';
import type { ReviewColors } from '@/constants/palettes';
import { Space, Typography } from '@/constants/visual-tokens';
import { ThemeSwitch } from './theme-switch';

export function ScreenHeading({ title, subtitle, colors }: { title: string; subtitle: string; colors: ReviewColors }) {
  return (
    <View style={styles.header}>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      {Platform.OS !== 'web' && <ThemeSwitch />}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  copy: { flex: 1, minWidth: 0, gap: Space.xxs },
  title: { ...Typography.screen, flexShrink: 1 },
  subtitle: Typography.label,
});
