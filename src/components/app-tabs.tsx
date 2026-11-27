import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

/**
 * Pestañas nativas (Android/iOS). Indicador de acento sólido con icono en contraste y etiqueta en negrita.
 * Tocar la pestaña activa vuelve a la raíz de su pila (comportamiento nativo por defecto).
 */
export default function AppTabs() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <NativeTabs
      backgroundColor={colors.backgroundElement}
      indicatorColor={colors.accent}
      tintColor={colors.onAccent}
      labelStyle={{ default: { color: colors.textSecondary }, selected: { color: colors.text, fontWeight: '700' } }}>
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>Inicio</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="personas">
        <NativeTabs.Trigger.Label>Personas</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="movimientos">
        <NativeTabs.Trigger.Label>Movimientos</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet" md="receipt_long" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="navegacion" hidden />
      <NativeTabs.Trigger name="explore" hidden />
      <NativeTabs.Trigger name="revision_paletas" hidden />
      <NativeTabs.Trigger name="revision_layouts" hidden />
      <NativeTabs.Trigger name="revision_movimientos" hidden />
    </NativeTabs>
  );
}
