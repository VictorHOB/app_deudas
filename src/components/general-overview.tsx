import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { createGeneralPreview, formatMoney, type PreviewScenario } from '@/constants/general-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { InteractivePressable } from './interactive-pressable';
import { FinancialCard } from './financial-card';
import { Border, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';

type Zone = 'obligaciones' | 'dinero' | 'terceros';
export function GeneralOverview({ colors, scenario }: { colors: ReviewColors; scenario?: PreviewScenario }) {
  const { moneyModes, obligationModes, thirdPartyModes, previewHistory } = createGeneralPreview(scenario);
  const zones = [
    { id: 'obligaciones', title: 'Obligaciones', modes: obligationModes },
    { id: 'dinero', title: 'Mi dinero', modes: moneyModes },
    { id: 'terceros', title: 'Por pagar y cobrar', modes: thirdPartyModes },
  ] as const;
  const [selected, setSelected] = useState<Zone>('dinero');
  const [modes, setModes] = useState<Record<Zone, string>>({ obligaciones: 'pendiente', dinero: 'actual', terceros: 'balance' });
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const zone = zones.find((item) => item.id === selected)!;
  const current = zone.modes.find((mode) => mode.id === modes[selected])!;
  const narrow = width > 0 && width < 760;
  const paired = narrow && width >= 280 && fontScale <= 1.3;
  const rows = narrow
    ? paired ? [[zones[0], zones[2]], [zones[1]]] : [[zones[0]], [zones[2]], [zones[1]]]
    : [zones];

  return (
    <View style={styles.layout} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.cardRows}>
        {rows.map((row) => (
          <View key={row.map((item) => item.id).join('-')} style={[styles.cards, narrow && styles.mobileRow]}>
            {row.map((item) => (
              <View key={item.id} style={styles.cardSlot}>
                <FinancialCard title={item.title} modes={item.modes} mode={modes[item.id]} colors={colors}
                  compact={narrow && item.id !== 'dinero'} showBreakdown={!narrow}
                  selected={selected === item.id} onSelect={() => setSelected(item.id)}
                  onModeChange={(mode) => setModes((previous) => ({ ...previous, [item.id]: mode }))} />
              </View>
            ))}
          </View>
        ))}
      </View>

      <View style={[styles.panel, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Resumen · {zone.title}</Text>
        <Text style={[Typography.secondary, { color: colors.textSecondary }]}>{current.label}</Text>
        <Text style={[styles.secondary, { color: colors.textSecondary }]}>
          {selected === 'dinero' ? 'Disponible es el dinero real registrado. Condonar una deuda no lo modifica.'
            : 'Cerrado incluye pagos, cobros y condonaciones. Condonar no es recibir ni entregar dinero.'}
        </Text>
        <View accessibilityLiveRegion="polite" style={styles.details}>
          {current.details.map((detail) => (
            <View key={detail.label} style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{detail.label}</Text>
              <Text style={[styles.value, { color: financialColor(colors, detail.tone, detail.amount) }]}>{formatMoney(detail.amount)}</Text>
            </View>
          ))}
          <View style={[styles.result, { borderTopColor: colors.border }]}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{current.caption}</Text>
            <Text style={[styles.total, { color: financialColor(colors, current.tone, current.amount) }]}>{formatMoney(current.amount)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.history}>
        <Text style={[styles.heading, { color: colors.text }]}>Últimos movimientos</Text>
        {previewHistory.map((movement) => (
          <InteractivePressable colors={colors} key={movement.id} accessibilityRole="button" accessibilityLabel={`Ver resumen de ${movement.label}`}
            onPress={() => setSelected(movement.zone as Zone)}
            style={[styles.movement, { borderBottomColor: surfaceBorder(colors) }]}>
            <View style={styles.rowLabel}>
              <Text style={[Typography.body, { color: colors.text }]}>{movement.label}</Text>
              <Text style={[styles.secondary, { color: colors.textSecondary }]}>{movement.detail}</Text>
            </View>
            <View style={styles.movementAmount}>
              <Text selectable style={[styles.value, { color: colors.textSecondary }]}>{formatMoney(movement.amount)}</Text>
              <Text style={[styles.secondary, { color: colors.textSecondary }]}>
                {movement.cashChange === 0 ? 'Mi dinero: sin cambio'
                  : `Mi dinero: ${movement.cashChange > 0 ? '+' : '−'}${formatMoney(Math.abs(movement.cashChange))}`}
              </Text>
            </View>
          </InteractivePressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { width: '100%', gap: Space.md },
  cardRows: { width: '100%', gap: Space.sm },
  cards: { width: '100%', flexDirection: 'row', gap: Space.md, alignItems: 'stretch' },
  mobileRow: { gap: Space.sm },
  cardSlot: { flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  panel: { padding: Space.md, borderWidth: Border.regular, borderRadius: Radius.surface, gap: Space.sm },
  heading: { ...Typography.section },
  details: { gap: Space.sm, marginTop: Space.xs },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Space.sm },
  rowLabel: { flex: 1, minWidth: 140 },
  value: { ...Typography.value },
  total: { ...Typography.result },
  result: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Space.sm, borderTopWidth: Border.regular, paddingTop: Space.md },
  history: { gap: Space.xs },
  movement: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Space.sm, paddingVertical: Space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  movementAmount: { alignItems: 'flex-end', gap: Space.xxs },
  secondary: { ...Typography.label, marginTop: Space.xxs },
});
