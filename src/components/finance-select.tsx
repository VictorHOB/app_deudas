import { BottomSheet, RNHostView } from '@expo/ui';
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { semanticPalette } from '@/constants/palettes';
import { Border, ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSelectFocus } from '@/hooks/use-select-focus';
import { InteractivePressable } from './interactive-pressable';

export type FinanceSelectProps = {
  label: string; value: string; options: { value: string; label: string }[];
  onChange: (value: string) => void; compact?: boolean;
  /** Muestra un buscador en la hoja. Por defecto, cuando hay más de 6 opciones. */
  searchable?: boolean;
};
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

/** Opciones completas, texto escalable y hoja nativa en Android, sin reducir las etiquetas. */
export function FinanceSelect({ label, value, options, onChange, compact = false, searchable }: FinanceSelectProps) {
  const colors = semanticPalette[useColorScheme()];
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const withSearch = searchable ?? options.length > 6;
  // La opción vacía («Elige…», «Sin persona») siempre queda visible arriba.
  const shown = withSearch && query.trim() ? options.filter(option => option.value === '' || normalized(option.label).includes(normalized(query.trim()))) : options;
  const trigger = useRef<ComponentRef<typeof InteractivePressable>>(null);
  useSelectFocus(open, trigger);
  const selected = options.find(option => option.value === value);
  function close() {
    setOpen(false);
    setQuery('');
  }
  return <View style={styles.field}>
    <Text style={[Typography.label, { color: colors.textSecondary }]}>{label}</Text>
    <InteractivePressable ref={trigger} colors={colors} accessibilityRole="button"
      accessibilityLabel={`${label}: ${selected?.label ?? ''}. Cambiar opción`}
      accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}
      style={[styles.trigger, compact && styles.compact, { borderColor: colors.border, backgroundColor: colors.backgroundSelected }]}>
      <Text style={[Typography.secondary, styles.optionText, { color: colors.accent }]}>{selected?.label}</Text>
      <Text accessible={false} style={[Typography.secondary, { color: colors.accent }]}>⌄</Text>
    </InteractivePressable>
    {(Platform.OS !== 'web' || open) && <BottomSheet isPresented={open} onDismiss={close} containerColor={colors.backgroundElement}
      contentPadding={0}>
      <RNHostView matchContents={{ vertical: true }}>
        <View style={[styles.sheet, { paddingBottom: Math.max(Space.md, insets.bottom), backgroundColor: colors.backgroundElement }]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[Typography.section, styles.optionText, { color: colors.text }]}>{label}</Text>
            <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel="Cerrar selector" onPress={close} style={styles.close}>
              <Text style={[Typography.secondary, { color: colors.accent }]}>Cerrar</Text>
            </InteractivePressable>
          </View>
          {withSearch && <TextInput value={query} onChangeText={setQuery} placeholder="Buscar…" accessibilityLabel={`Buscar en ${label}`}
            autoCorrect={false} placeholderTextColor={colors.textSecondary} selectionColor={colors.accent}
            style={[Typography.body, styles.search, { color: colors.text, borderColor: colors.accent, backgroundColor: colors.background }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />}
          {withSearch && query.trim() !== '' && shown.filter(option => option.value !== '').length === 0 &&
            <Text style={[Typography.secondary, { color: colors.textSecondary }]}>Sin resultados para «{query.trim()}».</Text>}
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: height * 0.55 }}>
            <View style={styles.options}>
              {shown.map(option => <InteractivePressable key={option.value} colors={colors} accessibilityRole="button"
                accessibilityLabel={option.label} accessibilityState={{ selected: option.value === value }} aria-pressed={option.value === value}
                onPress={(event) => { event.stopPropagation(); close(); onChange(option.value); }}
                style={[styles.option, { borderColor: option.value === value ? colors.accent : colors.border,
                  backgroundColor: option.value === value ? colors.backgroundSelected : colors.backgroundElement }]}>
                <Text style={[Typography.body, styles.optionText, { color: colors.text }]}>{option.label}</Text>
                <Text accessible={false} style={[Typography.body, { color: colors.accent }]}>{option.value === value ? '✓' : '○'}</Text>
              </InteractivePressable>)}
            </View>
          </ScrollView>
        </View>
      </RNHostView>
    </BottomSheet>}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: Space.xxs, minWidth: 0 },
  trigger: { minHeight: ControlSize.compact, borderWidth: Border.regular, borderRadius: Radius.control,
    padding: Space.sm, flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  compact: { minHeight: ControlSize.compact },
  optionText: { flex: 1, minWidth: 0, flexShrink: 1 },
  sheet: { padding: Space.md, gap: Space.sm, width: '100%', maxWidth: 640, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  close: { minHeight: ControlSize.touch, justifyContent: 'center', paddingHorizontal: Space.sm, borderRadius: Radius.control },
  options: { gap: Space.xs },
  search: { minHeight: ControlSize.touch, borderWidth: Border.selected, borderRadius: Radius.control, paddingHorizontal: Space.sm },
  option: { minHeight: ControlSize.row, padding: Space.sm, borderWidth: Border.regular, borderRadius: Radius.control,
    flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
