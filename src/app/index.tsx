import { useColorScheme } from '@/hooks/use-color-scheme';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GeneralOverview } from '@/components/general-overview';
import { ScreenHeading } from '@/components/screen-heading';
import { semanticPalette } from '@/constants/palettes';
import { BottomTabInset } from '@/constants/theme';

export default function HomeScreen() {
  const scheme = useColorScheme();
  const colors = semanticPalette[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeading title="Principal" subtitle="Mi estado financiero · Datos de ejemplo" colors={colors} />
        <GeneralOverview colors={colors} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', padding: Platform.OS === 'web' ? 20 : 16, paddingTop: Platform.OS === 'web' ? 104 : 12, paddingBottom: BottomTabInset + 24, gap: 20 },
});
