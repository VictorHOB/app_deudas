import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { InteractivePressable } from '@/components/interactive-pressable';
import { movementStatus, type LocatedMovement } from '@/constants/finance-preview';
import { formatMoney } from '@/constants/general-preview';
import { groupPath } from '@/constants/group-layout-preview';
import { movementReview, reviewAccountName, reviewLocations, type ReviewAccountRow } from '@/constants/movement-review';
import type { ReviewColors } from '@/constants/palettes';
import { Border, ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';

const modes = ['Todo', 'Cerrados', 'Pendientes', 'Lado a lado'] as const;
type Mode = typeof modes[number];
type Props = { colors: ReviewColors };

export function MovementReview({ colors }: Props) {
  const [mode, setMode] = useState<Mode>('Todo');
  const [axis, setAxis] = useState<'estado' | 'direccion'>('estado');
  const [location, setLocation] = useState('root');
  const [children, setChildren] = useState(true);
  const [showLocations, setShowLocations] = useState(false);
  const [parallel, setParallel] = useState(false);
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const data = movementReview(location, children);
  const paired = width >= (parallel ? 280 : 640) && fontScale <= 1.3;
  const currentLocation = reviewLocations.find(option => option.id === location)!;
  const count = (value: number, singular: string, plural: string) => `${value} ${value === 1 ? singular : plural}`;
  const copy: Record<Mode, string> = {
    Todo: 'Historial cronológico. Incluye deudas registradas, pagos, cobros, condonaciones y saldo inicial.',
    Cerrados: 'Operaciones realizadas. Incluye saldo inicial, pagos, cobros y condonaciones; una cuenta puede conservar un pendiente.',
    Pendientes: 'Saldo restante por cuenta, después de pagos y condonaciones. Cada cuenta aparece una sola vez.',
    'Lado a lado': axis === 'estado'
      ? 'Misma cuenta, dos importes: cerrado + pendiente = total registrado. Cerrado incluye pagos y condonaciones.'
      : 'Pendientes separados por dirección. Por pagar incluye obligaciones. No se compensan deudas entre personas.',
  };
  function choose(label: string, active: boolean, onPress: () => void) {
    return <InteractivePressable key={label} colors={colors} accessibilityRole="button" aria-pressed={active}
      accessibilityState={{ selected: active }} onPress={onPress}
      style={[styles.choice, { borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.backgroundSelected : colors.backgroundElement }]}>
      <Text style={[Typography.secondary, { color: active ? colors.accent : colors.text }]}>{active ? '✓ ' : ''}{label}</Text>
    </InteractivePressable>;
  }
  function panel(title: string, content: ReactNode, column = false) {
    return <View style={[styles.panel, column && paired && styles.pairMetric, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
      <Text accessibilityRole="header" style={[Typography.section, { color: colors.text }]}>{title}</Text>{content}
    </View>;
  }
  function empty() {
    return <Text style={[Typography.body, { color: colors.textSecondary }]}>No hay registros para esta consulta. Puedes cambiar la ubicación o incluir subniveles.</Text>;
  }
  function cashText(value: number) {
    return value === 0 ? 'Mi dinero: sin cambio' : `Mi dinero: ${value > 0 ? '+' : '−'}${formatMoney(Math.abs(value))}`;
  }
  function eventRow(event: LocatedMovement) {
    const route = groupPath(event.locationId).slice(1).map(group => group.name).join(' / ');
    return <View key={event.id} style={[styles.record, { borderColor: surfaceBorder(colors) }]}>
      <Text style={[Typography.cardTitle, { color: colors.text }]}>{event.label}</Text>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>{route} · {event.date}</Text>
      <Text style={[Typography.value, { color: colors.text }]}>{formatMoney(event.amount)} · {movementStatus(event)}</Text>
      <Text style={[Typography.secondary, { color: event.cashChange > 0 ? colors.income : event.cashChange < 0 ? colors.expense : colors.textSecondary }]}>{cashText(event.cashChange)}</Text>
    </View>;
  }
  function pendingRow(row: ReviewAccountRow) {
    const payable = row.account.direction === 'payable';
    return <View key={row.account.id} style={[styles.record, { borderColor: surfaceBorder(colors) }]}>
      <Text style={[Typography.cardTitle, { color: colors.text }]}>{reviewAccountName(row.account)}</Text>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>{row.account.obligation ? 'Obligación · ' : ''}{payable ? 'Por pagar' : 'Por cobrar'}</Text>
      <Text style={[Typography.amountCompact, { color: payable ? colors.expense : colors.income }]}>{formatMoney(row.pending)}</Text>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>Registrado {formatMoney(row.total)} · Cerrado {formatMoney(row.closed)}</Text>
    </View>;
  }
  function metric(label: string, amount: number, color: string, detail?: string, grow = false) {
    return <View style={[styles.metric, grow && paired && styles.pairMetric]}>
      <Text style={[Typography.secondary, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[Typography.amountCompact, { color }]}>{formatMoney(amount)}</Text>
      {!!detail && <Text style={[Typography.label, { color: colors.textSecondary }]}>{detail}</Text>}
    </View>;
  }
  return <View style={styles.screen} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {panel('Contexto de la consulta', <>
      <Text style={[Typography.body, { color: colors.text }]}>Mi dinero disponible: {formatMoney(data.available)}</Text>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>Saldo global. Cambiar la consulta no mueve dinero.</Text>
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityState={{ expanded: showLocations }}
        onPress={() => setShowLocations(!showLocations)} style={[styles.choice, { flexGrow: 0, borderColor: colors.border }]}>
        <Text style={[Typography.body, { color: colors.accent }]}>Ubicación: {currentLocation.label} {showLocations ? '▴' : '▾'}</Text>
      </InteractivePressable>
      {showLocations && <View style={styles.choices}>{reviewLocations.map(option => choose(option.label, location === option.id, () => { setLocation(option.id); setShowLocations(false); }))}</View>}
      <View style={styles.choices}>
        {choose('Solo aquí', !children, () => setChildren(false))}
        {choose('Incluir subniveles', children, () => setChildren(true))}
      </View>
    </>)}
    <View style={styles.choices}>{modes.map(option => choose(option, mode === option, () => setMode(option)))}</View>
    {mode === 'Lado a lado' && <View style={styles.choices}>
      {choose('Cerrados / Pendientes', axis === 'estado', () => setAxis('estado'))}
      {choose('Por pagar / Por cobrar', axis === 'direccion', () => setAxis('direccion'))}
    </View>}
    {mode === 'Lado a lado' && <View style={styles.choices}>
      {choose('Adaptable', !parallel, () => setParallel(false))}
      {choose('Dos columnas', parallel, () => setParallel(true))}
    </View>}
    <Text style={[Typography.secondary, { color: colors.textSecondary }]}>{copy[mode]}</Text>
    {mode === 'Todo' && panel(`Todo · ${count(data.events.length, 'operación', 'operaciones')}`, data.events.length ? data.events.map(eventRow) : empty())}
    {mode === 'Cerrados' && panel(`Cerrados · ${count(data.closed.length, 'operación', 'operaciones')}`, data.closed.length ? data.closed.map(eventRow) : empty())}
    {mode === 'Pendientes' && panel(`Pendientes · ${count(data.pending.length, 'cuenta', 'cuentas')}`, data.pending.length ? data.pending.map(pendingRow) : empty())}
    {mode === 'Lado a lado' && axis === 'estado' && panel(`Cerrados / Pendientes · ${count(data.accounts.length, 'cuenta', 'cuentas')}`, <>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>El saldo inicial se consulta en Todo o Cerrados. Aquí se comparan importes de deudas, no efectivo disponible.</Text>
      {data.accounts.length ? data.accounts.map(row => <View key={row.account.id} style={[styles.record, { borderColor: surfaceBorder(colors) }]}>
        <Text style={[Typography.cardTitle, { color: colors.text }]}>{reviewAccountName(row.account)}</Text>
        <Text style={[Typography.label, { color: colors.textSecondary }]}>Total registrado: {formatMoney(row.total)} · {row.account.direction === 'payable' ? 'Por pagar' : 'Por cobrar'}</Text>
        <View style={[styles.metrics, !paired && styles.stacked]}>
          {metric('Cerrado', row.closed, colors.textSecondary, `${row.account.direction === 'payable' ? 'Pagado' : 'Cobrado'} ${formatMoney(row.settled)} · Condonado ${formatMoney(row.forgiven)}`, true)}
          {metric('Pendiente', row.pending, row.pending === 0 ? colors.textSecondary : row.account.direction === 'payable' ? colors.expense : colors.income, undefined, true)}
        </View>
      </View>) : empty()}
    </>)}
    {mode === 'Lado a lado' && axis === 'direccion' && <>
      <View style={[styles.metrics, !paired && styles.stacked]}>
        {panel('Por pagar', <>
          {metric('Pendiente total', data.payable.reduce((sum, row) => sum + row.pending, 0), colors.expense)}
          {data.payable.length ? data.payable.map(pendingRow) : empty()}
        </>, true)}
        {panel('Por cobrar', <>
          {metric('Pendiente total', data.receivable.reduce((sum, row) => sum + row.pending, 0), colors.income)}
          {data.receivable.length ? data.receivable.map(pendingRow) : empty()}
        </>, true)}
      </View>
      <Text style={[Typography.label, { color: colors.textSecondary }]}>Los ingresos y gastos directos de Mi dinero se conservan en Todo. Adaptable apila los paneles en pantallas estrechas; Dos columnas permite compararlos en paralelo. Con letra ampliada se apilan para conservar la legibilidad.</Text>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  screen: { gap: Space.md },
  panel: { minWidth: 0, padding: Space.md, borderWidth: Border.regular, borderRadius: Radius.surface, gap: Space.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs },
  choice: { minHeight: ControlSize.touch, flexGrow: 1, flexBasis: 'auto', justifyContent: 'center', paddingHorizontal: Space.sm, paddingVertical: Space.xs, borderWidth: Border.regular, borderRadius: Radius.control },
  record: { paddingTop: Space.sm, paddingBottom: Space.xxs, borderTopWidth: Border.regular, gap: Space.xxs },
  metrics: { flexDirection: 'row', gap: Space.md, alignItems: 'stretch' },
  stacked: { flexDirection: 'column' },
  metric: { minWidth: 0, gap: Space.xxs },
  pairMetric: { flex: 1 },
});
