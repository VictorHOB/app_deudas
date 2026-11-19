import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { createGeneralPreview, formatMoney, type PreviewScenario } from '@/constants/general-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { FinancialCard } from './financial-card';
import { FontSize, surfaceBorder } from '@/constants/visual-tokens';

type Zone = 'obligaciones' | 'dinero' | 'terceros';
export function GeneralOverview({ colors, scenario = 'favor' }: { colors: ReviewColors; scenario?: PreviewScenario }) {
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
        <Text style={{ color: colors.textSecondary }}>{current.label}</Text>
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
          <Pressable key={movement.id} accessibilityRole="button" accessibilityLabel={`Ver resumen de ${movement.label}`}
            onPress={() => setSelected(movement.zone as Zone)}
            style={[styles.movement, { borderBottomColor: surfaceBorder(colors) }]}>
            <View style={styles.rowLabel}>
              <Text style={{ color: colors.text }}>{movement.label}</Text>
              <Text style={[styles.secondary, { color: colors.textSecondary }]}>{movement.detail}</Text>
            </View>
            <Text style={[styles.value, { color: colors.textSecondary }]}>
              {movement.amount > 0 ? '+' : ''}{formatMoney(movement.amount)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { width: '100%', gap: 24 },
  cardRows: { width: '100%', gap: 12 },
  cards: { width: '100%', flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  mobileRow: { gap: 12 },
  cardSlot: { flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  panel: { padding: 16, borderWidth: 1, borderRadius: 16, gap: 8 },
  heading: { fontSize: FontSize.section, fontWeight: '600' },
  details: { gap: 12, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  rowLabel: { flex: 1, minWidth: 140 },
  value: { fontSize: 15, fontVariant: ['tabular-nums'] },
  total: { fontSize: 24, fontWeight: '600', fontVariant: ['tabular-nums'] },
  result: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderTopWidth: 1, paddingTop: 16 },
  history: { gap: 8 },
  movement: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingVertical: 16, borderBottomWidth: 1 },
  secondary: { fontSize: 13, marginTop: 6 },
});
