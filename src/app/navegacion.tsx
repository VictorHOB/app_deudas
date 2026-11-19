import { useCallback, useState } from 'react';
import { BackHandler, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { GroupNavigation } from '@/components/group-navigation';
import { ScreenHeading } from '@/components/screen-heading';
import { sampleGroup, type SampleGroup } from '@/constants/group-layout-preview';
import { semanticPalette } from '@/constants/palettes';
import { BottomTabInset } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function NavigationScreen() {
  const { prueba } = useLocalSearchParams<{ prueba?: string }>();
  const stressTest = __DEV__ && prueba === 'extensa';
  const [locationId, setLocationId] = useState('externos');
  const current = sampleGroup(locationId);
  const colors = semanticPalette[useColorScheme()];
  const openGroup = (group: SampleGroup) => setLocationId(group.id);
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const parent = sampleGroup(locationId).parentId;
      if (!parent || parent === 'root') return false;
      setLocationId(parent);
      return true;
    });
    return () => subscription.remove();
  }, [locationId]));

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeading title="Categorías y cuentas" subtitle={stressTest ? 'Prueba visual · Nombres e importes grandes' : 'Datos de ejemplo'} colors={colors} />
        <GroupNavigation current={current} colors={colors} openGroup={openGroup} stressTest={stressTest} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', padding: Platform.OS === 'web' ? 20 : 16, paddingTop: Platform.OS === 'web' ? 104 : 12, paddingBottom: BottomTabInset + 24, gap: 20 },
});

