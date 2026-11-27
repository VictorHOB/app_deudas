import { StyleSheet, Text } from 'react-native';

import { ControlSize, Radius, Typography } from '@/constants/visual-tokens';
import { InteractivePressable } from './interactive-pressable';
import { useFinanceColors } from './finance-ui';

/** Engranaje de Configuración. «⚙︎» con selector de texto para que Android no lo pinte como emoji. */
export function SettingsButton({ onPress, active = false, size = ControlSize.touch }: { onPress: () => void; active?: boolean; size?: number }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel="Configuración"
    accessibilityState={{ selected: active }} onPress={onPress} hoverBackground={active ? undefined : colors.hover}
    style={[styles.button, { width: size, height: size, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.backgroundSelected : 'transparent' }]}>
    <Text style={[Typography.section, styles.glyph, { color: active ? colors.accent : colors.text }]}>{'⚙︎'}</Text>
  </InteractivePressable>;
}

const styles = StyleSheet.create({
  button: { width: ControlSize.touch, height: ControlSize.touch, borderRadius: Radius.capsule, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontSize: 22, lineHeight: 26 },
});
