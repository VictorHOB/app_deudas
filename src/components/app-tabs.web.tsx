import {
  TabList,
  TabListProps,
  Tabs,
  TabSlot,
  TabTrigger,
  TabTriggerSlotProps,
} from 'expo-router/ui';
import { router, usePathname, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import type { ComponentProps } from 'react';

import { SettingsButton } from './settings-button';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { InteractivePressable } from './interactive-pressable';
import { useAppTheme } from '@/contexts/app-theme';
import { semanticPalette, universePalette, type Universe } from '@/constants/palettes';
import { ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';

export default function AppTabs() {
  const pathname = usePathname();
  const active: Universe = pathname.startsWith('/personas') ? 'people' : pathname.startsWith('/movimientos') ? 'movements' : 'home';
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="home" href="/" asChild>
            <TabButton universe="home" root="/" active={active === 'home'}>Inicio</TabButton>
          </TabTrigger>
          <TabTrigger name="personas" href="/personas" asChild>
            <TabButton universe="people" root="/personas" active={active === 'people'}>Personas</TabButton>
          </TabTrigger>
          <TabTrigger name="movimientos" href="/movimientos" asChild>
            <TabButton universe="movements" root="/movimientos" active={active === 'movements'}>Movimientos</TabButton>
          </TabTrigger>
          <TabTrigger name="navegacion" href="/navegacion" style={{ display: 'none' }} />
          {__DEV__ && <TabTrigger name="revision_movimientos" href="/revision_movimientos" style={{ display: 'none' }} />}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

/** Web: «+ Registrar» en la barra (en móvil es un botón flotante). En la ficha de una persona, abre con esa persona. */
function RegisterButton({ compact, pathname }: { compact: boolean; pathname: string }) {
  const { scheme } = useAppTheme();
  const colors = semanticPalette[scheme];
  const base = pathname.startsWith('/personas') ? '/personas' : pathname.startsWith('/movimientos') ? '/movimientos' : '';
  const personId = pathname.match(/\/persona\/([^/?]+)/)?.[1];
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel="Registrar"
    onPress={() => router.push({ pathname: `${base}/registrar`, params: personId ? { kind: 'debt', personId } : { kind: 'record' } } as unknown as Href)}
    style={[styles.register, { backgroundColor: colors.accent, marginLeft: compact ? 2 : Space.sm }]}>
    <Text style={[Typography.secondary, { color: colors.onAccent, fontWeight: '700' }]}>{compact ? '+' : '+ Registrar'}</Text>
  </InteractivePressable>;
}

/**
 * Pestaña activa: relleno sólido con el tono de su universo y texto en negrita; inactivas: texto atenuado.
 * Volver a pulsar la pestaña activa regresa a la raíz de su pila; cambiar de pestaña conserva la ficha abierta.
 */
export function TabButton({ children, isFocused, style, universe = 'home', root, active, onPress, ...props }: TabButtonProps & { universe?: Universe; root?: Href; active?: boolean }) {
  const pathname = usePathname();
  const compact = useWindowDimensions().width < 600;
  const { scheme } = useAppTheme();
  const colors = semanticPalette[scheme];
  const tone = universePalette[scheme][universe];
  return (
    <InteractivePressable {...props} colors={colors} hoverBackground={isFocused ? undefined : colors.hover}
      onPress={(event) => {
        if (active && root && pathname !== root) { router.dismissTo(root); return; }
        onPress?.(event);
      }}
      accessibilityState={{ selected: isFocused }}
      style={(state) => [
        styles.tabButtonView,
        compact && styles.tabButtonCompact,
        { backgroundColor: isFocused ? tone.tone : 'transparent' },
        typeof style === 'function' ? style(state) : style,
      ]}>
      <View style={styles.tabContent}>
        {!isFocused && !compact && <View style={[styles.tabDot, { backgroundColor: tone.tone }]} />}
        <Text style={[Typography.secondary, { color: isFocused ? tone.onTone : colors.textSecondary, fontWeight: isFocused ? '700' : '500' }]}>
          {children}
        </Text>
      </View>
    </InteractivePressable>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & {
  ref?: ComponentProps<typeof Pressable>['ref'];
};

export function CustomTabList(props: TabListProps) {
  const compact = useWindowDimensions().width < 600;
  const pathname = usePathname();
  return (
    <View {...props} style={[styles.tabListContainer, compact && styles.tabListCompact]}>
      <ThemedView type="backgroundElement" style={[styles.innerContainer, compact && styles.innerCompact]}>
        {/* Web: engranaje de Configuración a la izquierda del menú. */}
        <View style={[styles.brandText, compact && styles.mobileBrand]}><SettingsButton active={pathname.endsWith('/ajustes')} onPress={() => {
          if (pathname.endsWith('/ajustes')) return;
          const base = pathname.startsWith('/personas') ? '/personas' : pathname.startsWith('/movimientos') ? '/movimientos' : '';
          router.push(`${base}/ajustes` as Href);
        }} /></View>

        {props.children}
        <RegisterButton compact={compact} pathname={pathname} />

      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    width: '100%',
    minWidth: 0,
    flexShrink: 1,
    flexWrap: 'wrap',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.capsule,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 0,
    gap: Spacing.one,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
  },
  // En pantallas estrechas el engranaje queda pegado a la izquierda de las pestañas, en la misma fila.
  mobileBrand: {
    marginRight: 0,
  },
  tabListCompact: { padding: Space.xs },
  register: { minHeight: 40, minWidth: 40, borderRadius: Radius.capsule, paddingHorizontal: Space.sm, alignItems: 'center', justifyContent: 'center' },
  innerCompact: { paddingHorizontal: Space.xs, flexWrap: 'nowrap', gap: 2 },
  tabButtonCompact: { paddingHorizontal: Space.xs },
  tabContent: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  tabDot: { width: 8, height: 8, borderRadius: 4 },
  tabButtonView: {
    minHeight: ControlSize.touch,
    justifyContent: 'center',
    paddingVertical: Space.xxs,
    paddingHorizontal: Space.sm,
    borderRadius: Radius.capsule,
  },
});
