import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { ReviewColors } from '@/constants/palettes';
import { Border, ControlSize, Interaction, Radius, Space, Typography } from '@/constants/visual-tokens';
import { InteractivePressable } from './interactive-pressable';

type Props = {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  colors: ReviewColors;
  onChange: (value: string) => void;
  compact?: boolean;
};

export function ModeSelector({ label, value, options, colors, onChange, compact = false }: Props) {
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const trigger = useRef<React.ElementRef<typeof Pressable>>(null);
  const selected = options.find((option) => option.id === value);

  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <>
      <InteractivePressable colors={colors} ref={trigger} accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label}. Cambiar modo`}
        accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}
        style={[styles.trigger, compact && styles.compactTrigger,
          compact && { minHeight: Math.max(ControlSize.compact, Math.ceil(Typography.label.lineHeight * 2 * fontScale + Space.md)) },
          { borderColor: colors.border, backgroundColor: colors.backgroundSelected }]}>
        <Text style={[styles.text, compact && styles.compactText, { color: colors.accent }]}>{selected?.label}</Text>
        <Text style={{ color: colors.accent }}>▾</Text>
      </InteractivePressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
            accessibilityLabel="Cerrar selector" onPress={close} />
          <View accessibilityViewIsModal style={[styles.menu, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
            <View style={styles.header}>
              <Text style={[styles.heading, { color: colors.text }]}>{label}</Text>
              <InteractivePressable colors={colors} onPress={close} accessibilityRole="button" style={styles.close}>
                <Text style={[Typography.secondary, { color: colors.accent }]}>Cerrar</Text>
              </InteractivePressable>
            </View>
            <ScrollView>
              {options.map((option) => (
                <InteractivePressable colors={colors} key={option.id} accessibilityRole="radio"
                  accessibilityState={{ checked: option.id === value }}
                  onPress={() => { onChange(option.id); close(); }}
                  style={[styles.option, { backgroundColor: option.id === value ? colors.backgroundSelected : colors.backgroundElement }]}>
                  <Text style={[styles.text, { color: colors.text }]}>{option.label}</Text>
                  <Text style={{ color: colors.accent }}>{option.id === value ? '✓' : ''}</Text>
                </InteractivePressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: Space.xs, padding: Space.sm, minHeight: ControlSize.touch, borderRadius: Radius.control, borderWidth: Border.regular },
  text: { ...Typography.secondary, flex: 1 },
  compactTrigger: { padding: Space.xs, gap: Space.xxs, minHeight: ControlSize.compact },
  compactText: { ...Typography.label, includeFontPadding: false },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Space.lg, backgroundColor: Interaction.scrim },
  menu: { width: '100%', maxWidth: 420, maxHeight: '80%', padding: Space.sm, borderRadius: Radius.surface, borderWidth: Border.regular },
  header: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginBottom: Space.xs },
  heading: { ...Typography.section, flex: 1 },
  close: { minHeight: ControlSize.touch, justifyContent: 'center', paddingHorizontal: Space.sm, borderRadius: Radius.control },
  option: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: ControlSize.row, padding: Space.sm, borderRadius: Radius.small, marginBottom: Space.xxs },
});
