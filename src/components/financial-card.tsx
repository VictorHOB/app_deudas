import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { formatMoney, type PreviewMode } from '@/constants/general-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { ModeSelector } from './mode-selector';
import { Border, ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { InteractivePressable } from './interactive-pressable';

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
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Ver resumen de ${title}`}
        accessibilityState={{ selected }} onPress={onSelect} disabled={!onSelect} style={[styles.body, compact && styles.compactBody]}>
        <View style={[styles.titleRow, compact && { minHeight: Math.ceil(Typography.cardTitle.lineHeight * 2 * fontScale), alignItems: 'flex-start' }]}>
          <Text style={[styles.title, compact && styles.compactTitle, { color: colors.text }]}>{title}</Text>
          {selected && <Text accessibilityLabel="Seleccionado" style={{ color: colors.accent }}>✓</Text>}
        </View>
        <Text style={[styles.amount, compact && styles.compactAmount, { color: amountColor }]}>{formatMoney(current.amount)}</Text>
        <Text style={[Typography.secondary, { color: colors.textSecondary }, compact && styles.compactCaption,
          compact && { minHeight: Math.ceil(Typography.secondary.lineHeight * 2 * fontScale) }]}>{current.caption}</Text>
      </InteractivePressable>
      <ModeSelector label={title} value={mode} options={modes} colors={colors} onChange={onModeChange} compact={compact} />
      {showBreakdown && (current.tone === 'balance' || title === 'Obligaciones') && (
        <View style={styles.breakdown}>
          {current.details.map((detail) => (
            <View key={detail.label} style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.textSecondary }]}>{detail.label}</Text>
              <Text style={[Typography.secondary, { color: financialColor(colors, detail.tone, detail.amount) }]}>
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
  card: { borderWidth: Border.regular, borderRadius: Radius.surface, padding: Space.md, gap: Space.md },
  compactCard: { padding: Space.sm, gap: Space.sm },
  compactBody: { minHeight: ControlSize.compact * 2, gap: Space.xs },
  compactTitle: Typography.cardTitle,
  compactAmount: Typography.amountCompact,
  compactCaption: { includeFontPadding: false },
  body: { gap: Space.sm, minHeight: 124, borderRadius: Radius.small },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.xs },
  title: { ...Typography.section, flexShrink: 1 },
  amount: Typography.amount,
  breakdown: { gap: Space.xs },
  detailRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Space.xs },
  detailLabel: { ...Typography.label, flex: 1, minWidth: 90 },
});
