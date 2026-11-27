import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Border, ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';
import { formatDay, today } from '@/domain/format';
import { Chip, useFinanceColors } from './finance-ui';
import { InteractivePressable } from './interactive-pressable';

const toDate = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : new Date();
};
const yesterday = () => { const date = new Date(); date.setDate(date.getDate() - 1); return today(date); };

/**
 * Fecha (Android/iOS): atajos Hoy / Ayer y el selector nativo del sistema para otra fecha.
 * El valor es siempre AAAA-MM-DD. En web hay una versión con campo de texto + calendario.
 */
export function DateField({ label, value, onChange, optional = false }: { label: string; value: string; onChange: (value: string) => void; optional?: boolean }) {
  const colors = useFinanceColors();
  const [open, setOpen] = useState(false);
  const isToday = value === today();
  const isYesterday = value === yesterday();
  return <View style={styles.field}>
    <Text style={[Typography.secondary, { color: colors.text }]}>{label}</Text>
    <View style={styles.row}>
      {optional && <Chip label="Sin fecha" selected={!value} onPress={() => onChange('')} />}
      <Chip label="Hoy" selected={isToday} onPress={() => onChange(today())} />
      <Chip label="Ayer" selected={isYesterday} onPress={() => onChange(yesterday())} />
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`${label}: elegir otra fecha`} onPress={() => setOpen(true)}
        hoverBackground={colors.hover} style={[styles.other, { borderColor: !!value && !isToday && !isYesterday ? colors.accent : colors.border }]}>
        <Text style={[Typography.label, { color: !!value && !isToday && !isYesterday ? colors.accent : colors.text }]}>
          {value && !isToday && !isYesterday ? formatDay(value) : 'Otra fecha…'}
        </Text>
      </InteractivePressable>
    </View>
    {open && <DateTimePicker value={value ? toDate(value) : new Date()} mode="date" accentColor={colors.accent}
      onValueChange={(_event, date) => { setOpen(false); onChange(today(date)); }}
      onDismiss={() => setOpen(false)} />}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: Space.xxs, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs, alignItems: 'center' },
  other: { minHeight: 40, borderWidth: Border.regular, borderRadius: Radius.capsule, paddingHorizontal: Space.sm, justifyContent: 'center', minWidth: ControlSize.touch },
});
