import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Border, ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';
import { today } from '@/domain/format';
import { DayTextInput } from './date-text';
import { Chip, useFinanceColors, useRevealOnFocus } from './finance-ui';
import { Icon } from './icon';
import { InteractivePressable } from './interactive-pressable';

const toDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : new Date();
};
const yesterday = () => { const date = new Date(); date.setDate(date.getDate() - 1); return today(date); };

/**
 * Fecha (Android/iOS): se escribe (DD/MM/AAAA, solo números) o se elige en el calendario del sistema; atajos Hoy / Ayer.
 * El valor es siempre AAAA-MM-DD.
 */
export function DateField({ label, value, onChange, optional = false }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean }) {
  const colors = useFinanceColors();
  const [open, setOpen] = useState(false);
  const field = useRevealOnFocus();
  return <View ref={field.ref} style={styles.field}>
    <Text style={[Typography.secondary, { color: colors.text }]}>{label}</Text>
    <View style={styles.row}>
      <DayTextInput label={label} value={value} onChange={onChange} optional={optional} onFocus={field.reveal} />
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`${label}: abrir calendario`} onPress={() => setOpen(true)}
        hoverBackground={colors.hover} style={[styles.calendar, { borderColor: colors.border }]}>
        <Icon name="calendar" size={20} color={colors.accent} />
      </InteractivePressable>
    </View>
    <View style={styles.row}>
      {optional && <Chip label="Sin fecha" selected={!value} onPress={() => onChange('')} />}
      <Chip label="Hoy" selected={value === today()} onPress={() => onChange(today())} />
      <Chip label="Ayer" selected={value === yesterday()} onPress={() => onChange(yesterday())} />
    </View>
    {open && <DateTimePicker value={value ? toDate(value) : new Date()} mode="date" accentColor={colors.accent}
      onValueChange={(_event, date) => { setOpen(false); onChange(today(date)); }}
      onDismiss={() => setOpen(false)} />}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: Space.xxs, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs, alignItems: 'center' },
  calendar: { width: ControlSize.touch, height: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
});
