import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { ReviewColors } from '@/constants/palettes';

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
      <Pressable ref={trigger} accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label}. Cambiar modo`}
        accessibilityState={{ expanded: open }} onPress={() => setOpen(true)}
        style={[styles.trigger, compact && styles.compactTrigger,
          compact && { minHeight: Math.max(56, Math.ceil(36 * fontScale + 16)) },
          { borderColor: colors.border, backgroundColor: colors.backgroundSelected }]}>
        <Text style={[styles.text, compact && styles.compactText, { color: colors.accent }]}>{selected?.label}</Text>
        <Text style={{ color: colors.accent }}>▾</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
            accessibilityLabel="Cerrar selector" onPress={close} />
          <View accessibilityViewIsModal style={[styles.menu, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
            <View style={styles.header}>
              <Text style={[styles.heading, { color: colors.text }]}>{label}</Text>
              <Pressable onPress={close} accessibilityRole="button" style={styles.close}>
                <Text style={{ color: colors.accent }}>Cerrar</Text>
              </Pressable>
            </View>
            <ScrollView>
              {options.map((option) => (
                <Pressable key={option.id} accessibilityRole="radio"
                  accessibilityState={{ checked: option.id === value }}
                  onPress={() => { onChange(option.id); close(); }}
                  style={[styles.option, { backgroundColor: option.id === value ? colors.backgroundSelected : colors.backgroundElement }]}>
                  <Text style={[styles.text, { color: colors.text }]}>{option.label}</Text>
                  <Text style={{ color: colors.accent }}>{option.id === value ? '✓' : ''}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, minHeight: 48, borderRadius: 10, borderWidth: 1 },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
  compactTrigger: { padding: 8, gap: 4, minHeight: 56 },
  compactText: { fontSize: 13, lineHeight: 18, includeFontPadding: false },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#00000066' },
  menu: { width: '100%', maxWidth: 420, maxHeight: '80%', padding: 12, borderRadius: 18, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  heading: { flex: 1, fontSize: 18, fontWeight: '600' },
  close: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, padding: 12, borderRadius: 8, marginBottom: 4 },
});
