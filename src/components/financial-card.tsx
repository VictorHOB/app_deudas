import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { formatMoney, type PreviewMode } from '@/constants/general-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { ModeSelector } from './mode-selector';
import { FontSize, surfaceBorder } from '@/constants/visual-tokens';

type Props = {
  title: string;
  modes: PreviewMode[];
  mode: string;
  colors: ReviewColors;
  onModeChange: (mode: string) => void;
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
  showBreakdown?: boolean;
};

export function FinancialCard({ title, modes, mode, colors, onModeChange, selected, onSelect, compact = false, showBreakdown = true }: Props) {
  const { fontScale } = useWindowDimensions();
  const current = modes.find((option) => option.id === mode) ?? modes[0];
  const amountColor = financialColor(colors, current.tone, current.amount);
  return (
    <View style={[styles.card, compact && styles.compactCard, { backgroundColor: colors.backgroundElement, borderColor: selected ? colors.accent : surfaceBorder(colors) }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Ver resumen de ${title}`}
        accessibilityState={{ selected }} onPress={onSelect} disabled={!onSelect} style={[styles.body, compact && styles.compactBody]}>
        <View style={[styles.titleRow, compact && { minHeight: Math.ceil(42 * fontScale), alignItems: 'flex-start' }]}>
          <Text style={[styles.title, compact && styles.compactTitle, { color: colors.text }]}>{title}</Text>
          {selected && <Text accessibilityLabel="Seleccionado" style={{ color: colors.accent }}>✓</Text>}
        </View>
        <Text style={[styles.amount, compact && styles.compactAmount, { color: amountColor }]}>{formatMoney(current.amount)}</Text>
        <Text style={[{ color: colors.textSecondary }, compact && styles.compactCaption,
          compact && { minHeight: Math.ceil(40 * fontScale) }]}>{current.caption}</Text>
      </Pressable>
      <ModeSelector label={title} value={mode} options={modes} colors={colors} onChange={onModeChange} compact={compact} />
      {showBreakdown && (current.tone === 'balance' || title === 'Obligaciones') && (
        <View style={styles.breakdown}>
          {current.details.map((detail) => (
            <View key={detail.label} style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>{detail.label}</Text>
              <Text style={{ color: financialColor(colors, detail.tone, detail.amount) }}>
                {formatMoney(detail.amount)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 16 },
  compactCard: { padding: 12, gap: 12, borderRadius: 16 },
  compactBody: { minHeight: 112, gap: 10 },
  compactTitle: { fontSize: 16, lineHeight: 21, includeFontPadding: false },
  compactAmount: { fontSize: 26, lineHeight: 32, includeFontPadding: false },
  compactCaption: { lineHeight: 20, includeFontPadding: false },
  body: { gap: 12, minHeight: 124 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: FontSize.section, fontWeight: '600', flexShrink: 1 },
  amount: { fontSize: FontSize.amount, fontWeight: '600', fontVariant: ['tabular-nums'] },
  breakdown: { gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  detailLabel: { flex: 1, minWidth: 90, fontSize: 13 },
});
