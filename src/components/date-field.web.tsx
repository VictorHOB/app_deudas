import { createElement, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Border, ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';
import { today } from '@/domain/format';
import { DayTextInput } from './date-text';
import { Chip, useFinanceColors, useRevealOnFocus } from './finance-ui';
import { Icon } from './icon';
import { InteractivePressable } from './interactive-pressable';

const yesterday = () => { const date = new Date(); date.setDate(date.getDate() - 1); return today(date); };

/**
 * Fecha (web/PC): se escribe (DD/MM/AAAA) o se elige en el calendario del navegador; atajos Hoy / Ayer.
 * El valor es siempre AAAA-MM-DD.
 */
export function DateField({ label, value, onChange, optional = false }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean }) {
  const colors = useFinanceColors();
  const picker = useRef<HTMLInputElement | null>(null);
  const field = useRevealOnFocus();
  return <View ref={field.ref} style={styles.field}>
    <Text style={[Typography.secondary, { color: colors.text }]}>{label}</Text>
    <View style={styles.row}>
      <DayTextInput label={label} value={value} onChange={onChange} optional={optional} onFocus={field.reveal} />
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`${label}: abrir calendario`} hoverBackground={colors.hover}
        onPress={() => { const input = picker.current; if (input) { if (typeof input.showPicker === 'function') input.showPicker(); else input.click(); } }}
        style={[styles.calendar, { borderColor: colors.border }]}>
        <Icon name="calendar" size={20} color={colors.accent} />
      </InteractivePressable>
      {/* Selector nativo del navegador, invisible: el botón lo abre. */}
      {createElement('input', { ref: picker, type: 'date', value, tabIndex: -1, 'aria-hidden': true,
        onChange: (event: { target: { value: string } }) => onChange(event.target.value),
        style: { position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' } })}
    </View>
    <View style={styles.row}>
      {optional && <Chip label="Sin fecha" selected={!value} onPress={() => onChange('')} />}
      <Chip label="Hoy" selected={value === today()} onPress={() => onChange(today())} />
      <Chip label="Ayer" selected={value === yesterday()} onPress={() => onChange(yesterday())} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: Space.xxs, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs, alignItems: 'center' },
  calendar: { width: ControlSize.touch, height: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
});
