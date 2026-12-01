import { StyleSheet } from 'react-native';

import { ControlSize, Radius } from '@/constants/visual-tokens';
import { Icon } from './icon';
import { InteractivePressable } from './interactive-pressable';
import { useFinanceColors } from './finance-ui';

/** Engranaje de Configuración (icono del sistema de símbolos, igual que el resto de la app). */
export function SettingsButton({ onPress, active = false, size = ControlSize.touch }: { onPress: () => void; active?: boolean; size?: number }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel="Configuración"
    accessibilityState={{ selected: active }} onPress={onPress} hoverBackground={active ? undefined : colors.hover}
    style={[styles.button, { width: size, height: size, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.backgroundSelected : 'transparent' }]}>
    <Icon name="settings" size={22} color={active ? colors.accent : colors.text} />
  </InteractivePressable>;
}

const styles = StyleSheet.create({
  button: { width: ControlSize.touch, height: ControlSize.touch, borderRadius: Radius.capsule, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
