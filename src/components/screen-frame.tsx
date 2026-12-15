import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFinanceSession } from '@/contexts/finance-session';
import { BottomTabInset, FloatingBottom } from '@/constants/theme';
import { Layout, Radius, Space, Typography } from '@/constants/visual-tokens';
import { useUniverse } from '@/hooks/use-universe';
import type { IconName } from './icon';
import { Copy, ErrorText, RevealField, Surface, useFinanceColors, type FieldNode } from './finance-ui';
import { Icon } from './icon';
import { InteractivePressable } from './interactive-pressable';
import { SettingsButton } from './settings-button';

/** Título de la pantalla actual: las listas lo pasan como `from` al abrir una ficha. */
export const ScreenTitle = createContext('');

const native = Platform.OS !== 'web';

/** Qué abre «+ Registrar» en esta pantalla: el formulario ya situado en su contexto. */
export type RegisterTarget = { kind: string; personId?: string; sourceId?: string };

/**
 * Marco común de cada pantalla.
 * - Zona de identidad: «‹ Volver» y título (con el icono de su concepto) y subtítulo. La fila tiene
 *   siempre la misma altura, para que nada cambie de sitio al pasar de una pantalla a otra.
 * - Registrar (2.3b): en el teléfono (nativo o web estrecha) es un botón flotante abajo a la derecha,
 *   al alcance del pulgar y siempre en el mismo sitio. En la web ancha sigue junto al título.
 * - Móvil: cabecera NATIVA de la pila, con el engranaje.
 * - Ambos: banda con el tono del universo y estados de carga/error.
 */
export function ScreenFrame({ title, subtitle, back, settings = false, register, icon, children }: {
  title: string; subtitle?: string; back?: string; settings?: boolean;
  /** Icono del concepto de la pantalla, junto al título (el mismo de su pestaña o botón). */
  icon?: IconName;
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
  const floating = native || width < 600;
  const keyboard = useKeyboardOpen();
  // «Registrar» siempre abre el formulario con lo que tienes delante ya elegido (persona o fuente).
  const openRegister = () => register && universe.openForm(register);
  // Al entrar o volver a un universo (Inicio, Personas, Movimientos), siempre desde arriba. Las fichas y
  // formularios se abren arriba y conservan su posición al volver de un formulario.
  const scroll = useRef<ScrollViewInstance>(null);
  const root = !back;
  useFocusEffect(useCallback(() => { if (root) scroll.current?.scrollTo({ y: 0, animated: false }); }, [root]));
  // Teléfono (14/12): al enfocar un campo, se sube hasta que su título quede justo bajo la cabecera, donde el
  // teclado nunca tapa. Funciona igual si Android encoge la ventana o si el teclado se pone encima.
  const reveal = useCallback((field: FieldNode | null) => {
    // Solo en el teléfono: en la web no hay teclado que tape y el navegador ya acerca el campo.
    if (!native || !field) return;
    // Un instante después del foco, cuando el teclado ya empezó a abrirse. La posición se mide dentro del
    // contenido desplazable (no depende de dónde esté ahora el desplazamiento).
    setTimeout(() => {
      const content = scroll.current?.getInnerViewRef();
      if (content) field.measureLayout(content, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - RevealMargin), animated: true }));
    }, 80);
  }, []);

  const body = loading || loadError ? <Surface>
    <Copy variant="section">{loading ? 'Cargando tus datos…' : 'No se pudieron cargar los datos'}</Copy>
    {!!loadError && <ErrorText>{loadError}</ErrorText>}
    {!!loadError && <Copy>Tus datos no se borraron. Cierra y vuelve a abrir la aplicación para intentarlo de nuevo.</Copy>}
  </Surface> : <ScreenTitle.Provider value={title}><RevealField value={reveal}>{children}</RevealField></ScreenTitle.Provider>;

  return <SafeAreaView edges={native ? ['left', 'right'] : ['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.background }]}>
    {native && <Stack.Screen options={{
      headerShown: true,
      title,
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: universe.color.tone,
      headerTitleStyle: { color: colors.text, fontWeight: '600' },
      ...(icon ? { headerTitle: () => <View style={styles.nativeTitle}>
        <Icon name={icon} size={22} color={universe.color.tone} />
        <Text numberOfLines={1} style={[Typography.section, { color: colors.text, flexShrink: 1 }]}>{title}</Text>
      </View> } : null),
      headerShadowVisible: false,
      headerRight: () => <View style={styles.headerActions}>
        {!settings && <SettingsButton size={40} onPress={universe.openSettings} />}
      </View>,
    }} />}
    {/* Banda con el tono del universo: identifica la pestaña sin colorear botones ni importes. */}
    <View style={[styles.universeBar, { backgroundColor: universe.color.tone }]} />
    <ScrollView ref={scroll} role={native ? undefined : 'main'} style={native ? undefined : webGutter} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={[styles.content, { paddingTop: top }, bottomRoom]}>
      {!native && <View style={styles.header}>
        {!!back && <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Volver a ${back}`}
          onPress={() => (router.canGoBack() ? router.back() : router.replace((universe.base || '/') as never))}
          hoverBackground={colors.hover} style={styles.back}>
          <Text numberOfLines={1} style={[Typography.secondary, { color: universe.color.tone, fontWeight: '600' }]}>‹ {back}</Text>
        </InteractivePressable>}
        <View style={styles.identity}>
          {!!icon && <Icon name={icon} size={26} color={universe.color.tone} />}
          <Text accessibilityRole="header" style={[Typography.screen, styles.title, { color: colors.text }]}>{title}</Text>
          {canRegister && !floating && <RegisterButton context={title} onPress={openRegister} />}
        </View>
        {!!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>}
      {native && !!subtitle && <Text style={[Typography.label, { color: colors.textSecondary }]}>{subtitle}</Text>}
      {body}
    </ScrollView>
    {canRegister && floating && !keyboard && <RegisterButton floating context={title} onPress={openRegister} />}
  </SafeAreaView>;
}

/**
 * Web: la barra de desplazamiento reserva el mismo hueco a ambos lados, para que el contenido centrado
 * quede alineado al píxel con la cápsula de la cabecera (que no tiene barra).
 */
/** Distancia entre el borde superior de la zona visible y el título del campo enfocado. */
const RevealMargin = Space.md;

const webGutter = { scrollbarGutter: 'stable both-edges' } as unknown as object;

/** El botón flotante se oculta mientras el teclado está abierto (no tapa el campo ni el buscador). */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!native) return;
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

/** floating: botón flotante (teléfono), por encima de la barra de pestañas. Si no, junto al título (web ancha). */
function RegisterButton({ onPress, context, floating = false }: { onPress: () => void; context: string; floating?: boolean }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Registrar en ${context}`} onPress={onPress}
    style={[styles.register, floating && styles.registerFloating, { backgroundColor: colors.accent }]}>
    <Icon name="add" size={floating ? 22 : 18} color={colors.onAccent} />
    <Text style={[Typography.secondary, { color: colors.onAccent, fontWeight: '600' }]}>Registrar</Text>
  </InteractivePressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Espacio inferior extra para que la barra de pestañas no tape la última fila.
  // El relleno va por fuera del ancho: las tarjetas miden lo mismo que la cápsula de la cabecera web.
  content: { width: '100%', maxWidth: Layout.contentWidth + 2 * (Platform.OS === 'web' ? Space.lg : Space.md), alignSelf: 'center', padding: Platform.OS === 'web' ? Space.lg : Space.md, paddingBottom: BottomTabInset + Space.huge + Space.xl, gap: Space.md },
  header: { gap: Space.xxs },
  // Altura fija (la del botón): el título queda en el mismo sitio con o sin «+ Registrar».
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 44 },
  title: { flex: 1, minWidth: 0 },
  register: { minHeight: 44, borderRadius: Radius.capsule, paddingHorizontal: Space.md, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: Space.xxs },
  // Encima de la barra de pestañas nativa (BottomTabInset) o del borde en la web estrecha.
  registerFloating: { position: 'absolute', right: Space.md, bottom: FloatingBottom, minHeight: 56, paddingLeft: Space.md, paddingRight: Space.lg,
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.3)' },
  headerActions:{ flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  universeBar: { height: 3, width: '100%' },
  nativeTitle: { flexDirection: 'row', alignItems: 'center', gap: Space.xs, maxWidth: '100%' },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: Space.xxs, borderRadius: Radius.small, maxWidth: '100%' },
});
