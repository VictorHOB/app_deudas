import { Platform, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useAppTheme, useHasHydrated } from '@/contexts/app-theme';
import { semanticPalette } from '@/constants/palettes';
import { ControlSize, Space, Typography } from '@/constants/visual-tokens';

export function ThemeSwitch() {
  const { width } = useWindowDimensions();
  const hydrated = useHasHydrated();
  const { scheme, setScheme } = useAppTheme();
  const colors = semanticPalette[scheme];
  return (
    <View style={styles.container}>
      {(Platform.OS !== 'web' || (hydrated && width >= 360)) && <Text style={[Typography.label, { color: colors.textSecondary }]}>{scheme === 'dark' ? 'Oscuro' : 'Claro'}</Text>}
      <Switch accessibilityLabel="Modo oscuro" value={scheme === 'dark'}
        onValueChange={(dark) => setScheme(dark ? 'dark' : 'light')}
        trackColor={{ false: colors.border, true: colors.accent }} />
    </View>
  );
}

const styles = StyleSheet.create({ container: { flexDirection: 'row', gap: Space.xs, alignItems: 'center', minHeight: ControlSize.touch } });
