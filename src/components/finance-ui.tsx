import { Host, Switch } from '@expo/ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { semanticPalette } from '@/constants/palettes';
import { Border, ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { InteractivePressable } from './interactive-pressable';
export { FinanceSelect as Select } from './finance-select';

export function useFinanceColors() { return semanticPalette[useColorScheme()]; }
type Tone = 'text' | 'textSecondary' | 'accent' | 'income' | 'expense';
export function Copy({ children, tone = 'text', variant = 'body' }: { children: ReactNode; tone?: Tone; variant?: keyof typeof Typography }) {
  const colors = useFinanceColors();
  const longAmount = ['amount', 'amountCompact', 'result'].includes(variant) && typeof children === 'string' && children.length > 18;
  return <Text selectable style={[Typography[variant], longAmount && Typography.value, { color: colors[tone], flexShrink: 1 }]}>{children}</Text>;
}
export function Surface({ children }: { children: ReactNode }) {
  const colors = useFinanceColors();
  return <View style={[ui.surface, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>{children}</View>;
}
export function ActionButton({ label, onPress, selected, primary = false, disabled = false }: { label: string; onPress: () => void; selected?: boolean; primary?: boolean; disabled?: boolean }) {
  const colors = useFinanceColors();
  return <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
    accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={[ui.button, { backgroundColor: selected || primary ? colors.backgroundSelected : colors.backgroundElement, borderColor: selected || primary ? colors.accent : colors.border }]}>
    <Text style={[Typography.secondary, { color: selected || primary ? colors.accent : colors.text, flexShrink: 1 }]}>{selected ? '✓ ' : ''}{label}</Text>
  </InteractivePressable>;
}
export function Input({ label, hint, ...props }: ComponentProps<typeof TextInput> & { label: string; hint?: string }) {
  const colors = useFinanceColors();
  const id = useId();
  return <View style={ui.field}>
    <Text nativeID={id} style={[Typography.secondary, { color: colors.text }]}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} accessibilityLabelledBy={id}
      placeholderTextColor={colors.textSecondary} selectionColor={colors.accent}
      style={[ui.input, props.multiline && ui.multiline, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }, props.style]} />
    {!!hint && <Copy variant="label" tone="textSecondary">{hint}</Copy>}
  </View>;
}
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const scheme = useColorScheme();
  const colors = useFinanceColors();
  return <Host matchContents colorScheme={scheme} seedColor={colors.accent} style={{ minHeight: ControlSize.touch, width: '100%' }}>
    <Switch label={label} value={value} onValueChange={onChange} />
  </Host>;
}
export const ui = StyleSheet.create({
  surface: { padding: Space.md, gap: Space.sm, borderRadius: Radius.surface, borderWidth: Border.regular, minWidth: 0 },
  field: { gap: Space.xxs, minWidth: 0 },
  input: { ...Typography.body, minHeight: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, paddingHorizontal: Space.sm, paddingVertical: Space.xs },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  button: { minHeight: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, justifyContent: 'center', alignItems: 'center', paddingVertical: Space.xs, paddingHorizontal: Space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Space.xs },
  column: { gap: Space.md, minWidth: 0 },
  grow: { flex: 1, minWidth: 0 },
  separator: { borderTopWidth: Border.regular, paddingTop: Space.sm, gap: Space.xs },
});
