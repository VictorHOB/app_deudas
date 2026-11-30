import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { createContext, useCallback, useRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFinanceSession } from '@/contexts/finance-session';
import { BottomTabInset } from '@/constants/theme';
import { Layout, Radius, Space, Typography } from '@/constants/visual-tokens';
import { useUniverse } from '@/hooks/use-universe';
import { Copy, ErrorText, Surface, useFinanceColors } from './finance-ui';
import { InteractivePressable } from './interactive-pressable';
import { SettingsButton } from './settings-button';

/** Título de la pantalla actual: las listas lo pasan como `from` al abrir una ficha. */
export const ScreenTitle = createContext('');

const native = Platform.OS !== 'web';

/** Qué abre «+ Registrar» en esta pantalla: el formulario ya situado en su contexto. */
export type RegisterTarget = { kind: string; personId?: string; sourceId?: string };

/**
 * Marco común de cada pantalla.
 * - Zona de identidad: «‹ Volver», título y subtítulo, con «+ Registrar» a la derecha del título.
 *   Así se ve dónde se va a registrar, y la fila tiene siempre la misma altura (haya botón o no),
 *   para que atrás, el título y lo de debajo no cambien de sitio al pasar de una pantalla a otra.
 * - Móvil: cabecera NATIVA de la pila; «+ Registrar» va en ella, junto al engranaje.
 * - Ambos: banda con el tono del universo y estados de carga/error.
 */
export function ScreenFrame({ title, subtitle, back, settings = false, register, children }: {
  title: string; subtitle?: string; back?: string; settings?: boolean;
  register?: RegisterTarget;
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
  const canRegister = !!register && !loading && !loadError;
  const openRegister = () => register && universe.openForm(register);
  // Al entrar o volver a un universo (Inicio, Personas, Movimientos), siempre desde arriba. Las fichas y
  // formularios se abren arriba y conservan su posición al volver de un formulario.
  const scroll = useRef<ScrollViewInstance>(null);
  const root = !back;
  useFocusEffect(useCallback(() => { if (root) scroll.current?.scrollTo({ y: 0, animated: false }); }, [root]));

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
      headerRight: () => <View style={styles.headerActions}>
        {canRegister && <RegisterButton compact context={title} onPress={openRegister} />}
        {!settings && <SettingsButton size={40} onPress={universe.openSettings} />}
      </View>,
    }} />}
    {/* Banda con el tono del universo: identifica la pestaña sin colorear botones ni importes. */}
    <View style={[styles.universeBar, { backgroundColor: universe.color.tone }]} />
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingTop: top }, bottomRoom]}>
      {!native && <View style={styles.header}>
        {!!back && <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Volver a ${back}`}
          onPress={() => (router.canGoBack() ? router.back() : router.replace((universe.base || '/') as never))}
          hoverBackground={colors.hover} style={styles.back}>
          <Text numberOfLines={1} style={[Typography.secondary, { color: universe.color.tone, fontWeight: '600' }]}>‹ {back}</Text>
        </InteractivePressable>}
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={[Typography.screen, styles.title, { color: colors.text }]}>{title}</Text>
          {canRegister && <RegisterButton context={title} onPress={openRegister} />}
        </View>
        {!!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>}
      {native && !!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {body}
    </ScrollView>
  </SafeAreaView>;
}

/** compact: solo «+» (cabecera nativa, para no recortar el título). */
function RegisterButton({ onPress, context, compact = false }: { onPress: () => void; context: string; compact?: boolean }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Registrar en ${context}`} onPress={onPress}
    style={[styles.register, compact && styles.registerCompact, { backgroundColor: colors.accent }]}>
    <Text style={[compact ? Typography.section : Typography.secondary, { color: colors.onAccent, fontWeight: '700' }]}>{compact ? '+' : '+ Registrar'}</Text>
  </InteractivePressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Espacio inferior extra para que la barra de pestañas no tape la última fila.
  content: { width: '100%', maxWidth: Layout.contentWidth, alignSelf: 'center', padding: Platform.OS === 'web' ? Space.lg : Space.md, paddingBottom: BottomTabInset + Space.huge + Space.xl, gap: Space.md },
  header: { gap: Space.xxs },
  // Altura fija (la del botón): el título queda en el mismo sitio con o sin «+ Registrar».
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 44 },
  title: { flex: 1, minWidth: 0 },
  register: { minHeight: 40, borderRadius: Radius.capsule, paddingHorizontal: Space.md, alignItems: 'center', justifyContent: 'center' },
  registerCompact: { width: 40, paddingHorizontal: 0 },
  headerActions:{ flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  universeBar: { height: 3, width: '100%' },
  back: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: Space.xxs, borderRadius: Radius.small, maxWidth: '100%' },
});
