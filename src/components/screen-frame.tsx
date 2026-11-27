import { router, Stack, useLocalSearchParams } from 'expo-router';
import { createContext, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFinanceSession } from '@/contexts/finance-session';
import { BottomTabInset } from '@/constants/theme';
import { Layout, Radius, Space, Typography } from '@/constants/visual-tokens';
import { useUniverse } from '@/hooks/use-universe';
import { Copy, ErrorText, Fab, Surface, useFinanceColors } from './finance-ui';
import { InteractivePressable } from './interactive-pressable';
import { SettingsButton } from './settings-button';

/** Título de la pantalla actual: las listas lo pasan como `from` al abrir una ficha. */
export const ScreenTitle = createContext('');

const native = Platform.OS !== 'web';

/**
 * Marco común de cada pantalla.
 * - Móvil: cabecera NATIVA de la pila (título, flecha/gesto de atrás del sistema, engranaje a la derecha)
 *   y botón flotante «+ Registrar».
 * - Web: título propio con enlace «‹ Volver a…» en fichas; el engranaje y «+ Registrar» están en la barra superior.
 * - Ambos: banda con el tono del universo y estados de carga/error.
 */
export function ScreenFrame({ title, subtitle, back, settings = false, fab, children }: {
  title: string; subtitle?: string; back?: string; settings?: boolean;
  /** Muestra «+ Registrar» (móvil). Con personId, el formulario abre ya con esa persona. */
  fab?: { personId?: string };
  children: ReactNode;
}) {
  const from = useLocalSearchParams<{ from?: string }>().from;
  if (back && back !== 'Cancelar' && typeof from === 'string' && from) back = from;
  const { loading, loadError } = useFinanceSession();
  const colors = useFinanceColors();
  const universe = useUniverse();
  const { width, height } = useWindowDimensions();
  // Móvil: media pantalla extra al final para que el teclado no tape el último campo editable.
  const bottomRoom = native ? { paddingBottom: BottomTabInset + Space.huge + Space.xl + Math.round(height * 0.5) } : null;
  const top = native ? Space.sm : width < 600 ? 92 : Layout.webHeaderClearance;

  const body = loading || loadError ? <Surface>
    <Copy variant="section">{loading ? 'Cargando tus datos…' : 'No se pudieron cargar los datos'}</Copy>
    {!!loadError && <ErrorText>{loadError}</ErrorText>}
    {!!loadError && <Copy>Tus datos no se borraron. Cierra y vuelve a abrir la aplicación para intentarlo de nuevo.</Copy>}
  </Surface> : <ScreenTitle.Provider value={title}>{children}</ScreenTitle.Provider>;

  return <SafeAreaView edges={native ? ['left', 'right'] : ['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
    {native && <Stack.Screen options={{
      headerShown: true,
      title,
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: universe.color.tone,
      headerTitleStyle: { color: colors.text, fontWeight: '600' },
      headerShadowVisible: false,
      headerRight: settings ? undefined : () => <SettingsButton size={40} onPress={universe.openSettings} />,
    }} />}
    {/* Banda con el tono del universo: identifica la pestaña sin colorear botones ni importes. */}
    <View style={[styles.universeBar, { backgroundColor: universe.color.tone }]} />
    <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingTop: top }, bottomRoom]}>
      {!native && <View style={styles.header}>
        {!!back && <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Volver a ${back}`}
          onPress={() => (router.canGoBack() ? router.back() : router.replace((universe.base || '/') as never))}
          hoverBackground={colors.hover} style={styles.back}>
          <Text numberOfLines={1} style={[Typography.secondary, { color: universe.color.tone, fontWeight: '600' }]}>‹ {back}</Text>
        </InteractivePressable>}
        <Text accessibilityRole="header" style={[Typography.screen, { color: colors.text }]}>{title}</Text>
        {!!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>}
      {native && !!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {body}
    </ScrollView>
    {native && fab && !loading && !loadError && <Fab label="Registrar"
      onPress={() => universe.openForm({ kind: fab.personId ? 'debt' : 'record', personId: fab.personId })} />}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Espacio inferior extra para que el botón flotante no tape la última fila.
  content: { width: '100%', maxWidth: Layout.contentWidth, alignSelf: 'center', padding: Platform.OS === 'web' ? Space.lg : Space.md, paddingBottom: BottomTabInset + Space.huge + Space.xl, gap: Space.md },
  header: { gap: Space.xxs },
  universeBar: { height: 3, width: '100%' },
  back: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: Space.xxs, borderRadius: Radius.small, maxWidth: '100%' },
});
