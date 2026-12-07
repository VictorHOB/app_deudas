import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { defaultOrder, type ListSort, type SortKey } from '@/domain/sorting';
import { useFinanceColors } from './finance-ui';
import { Icon, type IconName } from './icon';
import { InteractivePressable } from './interactive-pressable';

export type SortOption = { key: SortKey; icon: IconName; label: string };

/** Lo que dice el botón de sentido, según el criterio: [ascendente, descendente]. */
const directionText: Record<SortKey, [string, string]> = {
  name: ['A–Z', 'Z–A'],
  money: ['Menor', 'Mayor'],
  activity: ['Antiguo', 'Reciente'],
};

// El orden elegido se recuerda mientras la app está abierta (por lista), también al cambiar de pestaña.
const remembered = new Map<string, ListSort>();

export function useListSort(list: string, initial: ListSort) {
  const [sort, setSort] = useState<ListSort>(() => remembered.get(list) ?? initial);
  const update = (next: ListSort) => { remembered.set(list, next); setSort(next); };
  return [sort, update] as const;
}

/**
 * Barra de orden (2.3b): botones de icono exclusivos (solo uno activo) y, aparte, el sentido.
 * Al cambiar de criterio, el sentido vuelve al natural de ese criterio (A–Z, mayor, reciente).
 * El botón de sentido tiene ancho fijo: al invertir, nada de alrededor se mueve.
 */
export function SortBar({ options, value, onChange }: { options: SortOption[]; value: ListSort; onChange: (sort: ListSort) => void }) {
  const colors = useFinanceColors();
  const current = options.find(option => option.key === value.key) ?? options[0];
  const [asc, desc] = directionText[value.key];
  const text = value.order === 'asc' ? asc : desc;
  return <View style={styles.bar} accessibilityRole="toolbar" accessibilityLabel="Ordenar la lista">
    <View style={styles.keys}>
      {options.map(option => {
        const selected = option.key === value.key;
        return <InteractivePressable key={option.key} colors={colors} accessibilityRole="button" aria-pressed={selected}
          accessibilityLabel={`Ordenar por ${option.label}`} accessibilityState={{ selected }}
          onPress={() => { if (!selected) onChange({ key: option.key, order: defaultOrder(option.key) }); }}
          hoverBackground={selected ? undefined : colors.hover}
          style={[styles.key, { backgroundColor: selected ? colors.backgroundSelected : 'transparent', borderColor: selected ? colors.accent : surfaceBorder(colors) }]}>
          <Icon name={option.icon} size={20} color={selected ? colors.accent : colors.textSecondary} />
        </InteractivePressable>;
      })}
    </View>
    <InteractivePressable colors={colors} accessibilityRole="button"
      accessibilityLabel={`Orden por ${current.label}: ${text}. Toca para invertir`}
      onPress={() => onChange({ key: value.key, order: value.order === 'asc' ? 'desc' : 'asc' })} hoverBackground={colors.hover}
      style={[styles.direction, { borderColor: surfaceBorder(colors) }]}>
      <Icon name={value.order === 'asc' ? 'ascending' : 'descending'} size={18} color={colors.accent} />
      <Text style={[Typography.label, { color: colors.text, fontWeight: '600' }]}>{text}</Text>
    </InteractivePressable>
  </View>;
}

/** Inicial de la persona en un círculo: se reconoce antes que leer el nombre. Colores sin verde ni rojo (ya significan me deben / debo). */
const avatarTones = ['#93A8F8', '#C9A5F7', '#F5A8CC', '#8FCBF5', '#B8C2D6', '#E3B7F0'];
export function Avatar({ id, name, size = 36 }: { id: string; name: string; size?: number }) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const initial = name.trim().charAt(0).toLocaleUpperCase() || '?';
  return <View accessible={false} importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: avatarTones[hash % avatarTones.length] }}>
    <Text style={{ fontSize: Math.round(size * 0.45), lineHeight: Math.round(size * 0.6), fontWeight: '600', color: '#141A2A' }}>{initial}</Text>
  </View>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.xs },
  keys: { flexDirection: 'row', gap: Space.xs },
  key: { width: ControlSize.touch, height: ControlSize.touch - 4, borderWidth: 1, borderRadius: Radius.control, alignItems: 'center', justifyContent: 'center' },
  direction: { minWidth: 112, height: ControlSize.touch - 4, borderWidth: 1, borderRadius: Radius.control, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: Space.xxs, paddingHorizontal: Space.sm },
});
