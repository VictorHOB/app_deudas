import { useColorScheme } from '@/hooks/use-color-scheme';
import { Link, Redirect } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GeneralOverview } from '@/components/general-overview';
import { previewScenarios, type PreviewScenario } from '@/constants/general-preview';
import { contrastRatio, semanticPalette } from '@/constants/palettes';
import { BottomTabInset } from '@/constants/theme';

const appearances = ['Sistema', 'Claro', 'Oscuro'] as const;
type Appearance = (typeof appearances)[number];

export default function RevisionPaletas() {
  if (!__DEV__) return <Redirect href="/" />;
  return <RevisionPaletasScreen />;
}

function RevisionPaletasScreen() {
  const [appearance, setAppearance] = useState<Appearance>('Sistema');
  const [scenario, setScenario] = useState<PreviewScenario>('favor');
  const [mobilePreview, setMobilePreview] = useState(false);
  const system = useColorScheme();
  const dark = appearance === 'Oscuro' || (appearance === 'Sistema' && system === 'dark');
  const palette = semanticPalette;
  const colors = palette[dark ? 'dark' : 'light'];
  const checks = [
    { name: 'Texto principal / tarjeta', foreground: colors.text, background: colors.backgroundElement, minimum: 4.5 },
    { name: 'Texto secundario / tarjeta', foreground: colors.textSecondary, background: colors.backgroundElement, minimum: 4.5 },
    { name: 'Texto principal / fondo', foreground: colors.text, background: colors.background, minimum: 4.5 },
    { name: 'Acento / selección', foreground: colors.accent, background: colors.backgroundSelected, minimum: 4.5 },
    { name: 'Por cobrar / tarjeta', foreground: colors.income, background: colors.backgroundElement, minimum: 4.5 },
    { name: 'Por pagar / tarjeta', foreground: colors.expense, background: colors.backgroundElement, minimum: 4.5 },
    { name: 'Borde / selección', foreground: colors.border, background: colors.backgroundSelected, minimum: 3 },
  ];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/" style={[styles.back, { color: colors.accent }]}>← Inicio</Link>
        <Text style={[styles.heading, { color: colors.text }]}>Revisión de paletas</Text>
        <Text style={{ color: colors.textSecondary }}>Datos de ejemplo · Selección temporal</Text>

        <Text style={[styles.label, { color: colors.text }]}>Apariencia</Text>
        <View style={styles.options}>
          {appearances.map((option) => (
            <Pressable key={option} accessibilityRole="button"
              accessibilityState={{ selected: appearance === option }}
              onPress={() => setAppearance(option)}
              style={[styles.option, { borderColor: appearance === option ? colors.accent : colors.border,
                backgroundColor: appearance === option ? colors.backgroundSelected : colors.backgroundElement }]}>
              <Text style={{ color: colors.text }}>{appearance === option ? '✓ ' : ''}{option}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Escenario de prueba</Text>
        <View style={styles.options}>
          {previewScenarios.map((option) => (
            <Pressable key={option.id} accessibilityRole="button"
              accessibilityState={{ selected: scenario === option.id }} onPress={() => setScenario(option.id)}
              style={[styles.option, { borderColor: scenario === option.id ? colors.accent : colors.border,
                backgroundColor: scenario === option.id ? colors.backgroundSelected : colors.backgroundElement }]}>
              <Text style={{ color: colors.text }}>{scenario === option.id ? '✓ ' : ''}{option.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.legend}>
          <Text style={{ color: colors.income }}>Por cobrar</Text>
          <Text style={{ color: colors.expense }}>Por pagar</Text>
          <Text style={{ color: colors.textSecondary }}>Cerrado / sin pendientes</Text>
          <Text style={{ color: colors.accent }}>Selección</Text>
        </View>
        {Platform.OS === 'web' && (
          <>
            <Text style={[styles.label, { color: colors.text }]}>Distribución de prueba</Text>
            <View style={styles.options}>
              {[false, true].map((mobile) => (
                <Pressable key={String(mobile)} accessibilityRole="button"
                  accessibilityState={{ selected: mobilePreview === mobile }} onPress={() => setMobilePreview(mobile)}
                  style={[styles.option, { borderColor: mobilePreview === mobile ? colors.accent : colors.border,
                    backgroundColor: mobilePreview === mobile ? colors.backgroundSelected : colors.backgroundElement }]}>
                  <Text style={{ color: colors.text }}>{mobilePreview === mobile ? '✓ ' : ''}{mobile ? 'Móvil · 400 px' : 'Adaptable'}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <View style={[styles.preview, mobilePreview && styles.mobilePreview]}>
          <GeneralOverview colors={colors} scenario={scenario} />
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Contraste · {dark ? 'Oscuro' : 'Claro'}</Text>
        <Text style={{ color: colors.textSecondary }}>
          Objetivo de texto normal 4,5:1 y borde de control 3:1. Revisa también legibilidad y foco en tu dispositivo.
        </Text>
        {checks.map((check) => {
          const ratio = contrastRatio(check.foreground, check.background);
          return (
            <View key={check.name} style={styles.row}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{check.name}</Text>
              <Text style={{ color: colors.text }}>{ratio.toFixed(2)}:1 · {ratio >= check.minimum ? 'Cumple' : 'Revisar'}</Text>
            </View>
          );
        })}

        <Text style={[styles.label, { color: colors.text }]}>Colores de {palette.name}</Text>
        {Object.entries(colors).map(([name, color]) => (
          <View key={name} style={styles.row}>
            <View style={[styles.swatch, { backgroundColor: color, borderColor: colors.border }]} />
            <Text style={[styles.rowLabel, { color: colors.text }]}>{name}</Text>
            <Text selectable style={{ color: colors.textSecondary }}>{color}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center', padding: 20, paddingTop: Platform.OS === 'web' ? 112 : 16, paddingBottom: BottomTabInset + 32, gap: 16 },
  heading: { fontSize: 28, fontWeight: '600' },
  label: { fontSize: 16, fontWeight: '600' },
  back: { paddingVertical: 12, alignSelf: 'flex-start' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  rowLabel: { flexGrow: 1, flexShrink: 1 },
  swatch: { width: 24, height: 24, borderWidth: 1, borderRadius: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  preview: { width: '100%' },
  mobilePreview: { maxWidth: 400, alignSelf: 'center' },
});
