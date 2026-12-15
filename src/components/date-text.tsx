import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { Border, ControlSize, Radius, Space, Typography } from '@/constants/visual-tokens';
import { formatDay, maskDay, parseDay } from '@/domain/format';
import { useFinanceColors } from './finance-ui';

/**
 * Campo de fecha escrito a mano: DD/MM/AAAA, solo números (las barras se ponen solas).
 * Mientras la fecha está incompleta o no existe, el valor que sale es '' y se muestra un aviso.
 */
export function DayTextInput({ label, value, onChange, optional, onFocus }: { label: string; value: string; onChange: (value: string) => void; optional: boolean; onFocus?: () => void }) {
  const colors = useFinanceColors();
  const [text, setText] = useState(value ? formatDay(value) : '');
  // Si el valor cambia desde fuera (Hoy, Ayer, calendario, Sin fecha), el texto lo sigue.
  useEffect(() => {
    setText(current => (value ? (parseDay(current) === value ? current : formatDay(value)) : parseDay(current) ? '' : current));
  }, [value]);
  const complete = text.length === 10;
  const invalid = text !== '' && !parseDay(text);
  return <>
    <TextInput value={text} keyboardType="number-pad" inputMode="numeric" maxLength={10} onFocus={onFocus}
      onChangeText={raw => { const next = maskDay(raw); setText(next); onChange(parseDay(next)); }}
      placeholder={optional ? 'Sin fecha · DD/MM/AAAA' : 'DD/MM/AAAA'} accessibilityLabel={`${label} (DD/MM/AAAA)`}
      placeholderTextColor={colors.textSecondary} selectionColor={colors.accent}
      style={[Typography.body, styles.input, { color: colors.text, borderColor: invalid && complete ? colors.danger : colors.border, backgroundColor: colors.background, outlineStyle: 'none' } as object]} />
    {invalid && <Text style={[Typography.label, styles.hint, { color: complete ? colors.danger : colors.textSecondary }]}>
      {complete ? 'Esa fecha no existe.' : 'Escribe día, mes y año: DD/MM/AAAA.'}</Text>}
  </>;
}

const styles = StyleSheet.create({
  input: { flexGrow: 1, flexBasis: 140, minWidth: 140, minHeight: ControlSize.touch, borderWidth: Border.regular, borderRadius: Radius.control, paddingHorizontal: Space.sm },
  hint: { width: '100%' },
});
