import { Link, Redirect } from 'expo-router';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MovementReview } from '@/components/movement-review';
import { ScreenHeading } from '@/components/screen-heading';
import { semanticPalette } from '@/constants/palettes';
import { BottomTabInset } from '@/constants/theme';
import { Layout, Space, Typography } from '@/constants/visual-tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function RevisionMovimientos() {
  const colors = semanticPalette[useColorScheme()];
  if (!__DEV__) return <Redirect href="/" />;
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/navegacion" style={[Typography.body, { color: colors.accent }]}>← Categorías y cuentas</Link>
        <ScreenHeading title="Revisión de movimientos" subtitle="Prototipo · Mismos datos, distintas lecturas" colors={colors} />
        <MovementReview colors={colors} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: Layout.contentWidth, alignSelf: 'center', padding: Platform.OS === 'web' ? Space.lg : Space.md, paddingTop: Platform.OS === 'web' ? Layout.webHeaderClearance : Space.sm, paddingBottom: BottomTabInset + Space.xl, gap: Space.lg },
});
