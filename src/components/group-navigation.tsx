import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { formatMoney } from '@/constants/general-preview';
import { accountTotals, groupChildren, groupPath, groupTotals, locatedMovements, locationPath, MAX_GROUP_LEVELS, sampleGroup, type SampleGroup } from '@/constants/group-layout-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { FontSize, surfaceBorder } from '@/constants/visual-tokens';

type Props = { current: SampleGroup; colors: ReviewColors; openGroup: (group: SampleGroup) => void; stressTest?: boolean };

function NavigationButton({ colors, style, ...props }: ComponentProps<typeof Pressable> & { colors: ReviewColors }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return <Pressable {...props} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    onFocus={() => setFocused(Platform.OS === 'web')} onBlur={() => setFocused(false)} android_ripple={{ color: colors.backgroundSelected }}
    style={(state) => [typeof style === 'function' ? style(state) : style,
      !props.disabled && (hovered || focused || state.pressed) && { backgroundColor: colors.backgroundSelected, borderColor: colors.accent },
      state.pressed && { opacity: 0.7 }, props.disabled && { opacity: 0.45 }]} />;
}

export function GroupNavigation({ current, colors, openGroup, stressTest = false }: Props) {
  const { fontScale } = useWindowDimensions();
  const [summaryWidth, setSummaryWidth] = useState(0);
  const [routeWidth, setRouteWidth] = useState(0);
  const routeScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const names: Record<string, string> = stressTest ? {
    amigos: 'Amistades y colaboradores del proyecto personal',
    tom: 'Tom Alejandro Fernández de la Cruz',
    'prestamo-tom': 'Préstamo para estudios y equipamiento del negocio familiar',
  } : {};
  const label = (group: SampleGroup) => names[group.id] ?? group.name;
  const money = (amount: number) => formatMoney(stressTest ? amount * 31250 : amount);
  const [exploring, setExploring] = useState(true);
  const [includeChildren, setIncludeChildren] = useState(false);
  const [creationHint, setCreationHint] = useState<'movement' | 'category' | 'account' | null>(null);
  const [creationMenu, setCreationMenu] = useState(false);
  const path = groupPath(current.id).filter((group) => group.id !== 'root');
  const supertype = path[0];
  const route = locationPath(current.id);
  const movements = locatedMovements(current.id, includeChildren);
  const children = route.length < MAX_GROUP_LEVELS ? groupChildren(current.id) : [];
  const fullPath = route.map(label).join(' › ') || 'Inicio';
  const pending = current.kind === 'account' || includeChildren ? groupTotals(current.id) : { receivable: 0, payable: 0 };
  const account = current.kind === 'account' ? accountTotals(current) : null;
  const canCreateCategory = current.kind !== 'account' && route.length < MAX_GROUP_LEVELS;
  const locationType = current.kind === 'account' ? 'CUENTA' : route.length > 1 ? 'SUBCATEGORÍA' : 'CATEGORÍA';
  const iconActions = Platform.OS === 'android';

  function go(group: SampleGroup) {
    openGroup(group);
    setCreationHint(null);
    setCreationMenu(false);
  }

  return (
    <View style={styles.frame}>
      <View style={[styles.headerZone, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
      <View style={[styles.supertypes, { borderBottomColor: colors.border }]}>
        {['dinero', 'obligaciones', 'externos'].map((id) => (
          <NavigationButton colors={colors} key={id} accessibilityRole="button" accessibilityState={{ selected: supertype?.id === id }}
            onPress={() => go(sampleGroup(id))}
            style={[styles.supertype, { flex: id === 'dinero' ? 0.9 : 1.4, borderBottomColor: supertype?.id === id ? colors.accent : 'transparent' }]}>
            <Text style={{ color: supertype?.id === id ? colors.accent : colors.textSecondary,
              fontWeight: supertype?.id === id ? '700' : '400', textAlign: 'center' }}>{sampleGroup(id).name}</Text>
          </NavigationButton>
        ))}
      </View>
      <View style={styles.address}>
        <View style={styles.route} onLayout={(event) => setRouteWidth(event.nativeEvent.layout.width)}>
          <ScrollView key={current.id} ref={routeScroll} horizontal style={styles.routeScroll} contentContainerStyle={styles.crumbs}
            onContentSizeChange={() => routeScroll.current?.scrollToEnd({ animated: false })}>
            {route.length === 0 && <Text style={[styles.placeholder, { color: colors.textSecondary }]}>Ubicación</Text>}
            {route.map((group, index) => (
              <View key={group.id} style={styles.pathPart}>
                {index > 0 && <Text style={{ color: colors.textSecondary }}>›</Text>}
                <NavigationButton colors={colors} accessibilityRole="button" accessibilityLabel={`Ir a ${label(group)}`}
                  accessibilityState={{ selected: index === route.length - 1 }} onPress={() => go(group)}
                  style={[styles.crumb, { maxWidth: routeWidth > 0 ? Math.max(120, routeWidth - 16) : undefined,
                    backgroundColor: colors.backgroundSelected, borderColor: colors.border }]}>
                  <Text style={{ color: colors.accent }}>{label(group)}</Text>
                </NavigationButton>
              </View>
            ))}
          </ScrollView>
        </View>
        <View style={styles.actions}>
          <NavigationButton colors={colors} accessibilityRole="button" accessibilityLabel={`Nuevo registro en ${fullPath}`}
            accessibilityHint="Añade un movimiento en la ubicación seleccionada. Acción orientativa."
            onLongPress={() => { setCreationMenu(false); setCreationHint('movement'); }}
            onPress={() => { setCreationMenu(false); setCreationHint(creationHint === 'movement' ? null : 'movement'); }}
            style={[styles.create, iconActions && styles.iconAction, { backgroundColor: colors.backgroundSelected, borderColor: colors.accent }]}>
            {iconActions ? <SymbolView accessible={false} name={{ android: 'add' }} tintColor={colors.accent} size={24} />
              : <Text style={[styles.actionText, { color: colors.accent }]}>+ Nuevo registro</Text>}
          </NavigationButton>
          <NavigationButton colors={colors} accessibilityRole="button" accessibilityLabel={`Crear categoría o cuenta en ${fullPath}`}
            accessibilityState={{ expanded: creationMenu, disabled: !canCreateCategory }}
            disabled={!canCreateCategory} accessibilityHint={!canCreateCategory ? 'Las cuentas y el tercer nivel no admiten más categorías ni cuentas.' : 'Abre las opciones Nueva categoría y Nueva cuenta.'}
            onLongPress={() => { setCreationHint(null); setCreationMenu(true); }}
            onPress={() => { setCreationHint(null); setCreationMenu(!creationMenu); }}
            style={[styles.create, iconActions && styles.iconAction, { borderColor: colors.border }]}>
            {iconActions ? <SymbolView accessible={false} name={{ android: 'create_new_folder' }} tintColor={colors.accent} size={24} />
              : <Text style={[styles.actionText, { color: colors.accent }]}>Categoría / cuenta ▾</Text>}
          </NavigationButton>
        </View>
      </View>
      {creationMenu && (
        <View style={[styles.creationMenu, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>Crear en: {fullPath}</Text>
          {(['category', 'account'] as const).map((kind) => (
            <NavigationButton colors={colors} key={kind} accessibilityRole="button"
              onPress={() => { setCreationMenu(false); setCreationHint(kind); }} style={styles.menuOption}>
              <Text style={{ color: colors.accent }}>{kind === 'category' ? 'Nueva categoría' : 'Nueva cuenta'}</Text>
              <Text style={[styles.caption, { color: colors.textSecondary }]}>{kind === 'category' ? 'Organiza registros y cuentas.' : 'Agrupa movimientos de un mismo asunto.'}</Text>
            </NavigationButton>
          ))}
          <NavigationButton colors={colors} accessibilityRole="button" onPress={() => setCreationMenu(false)} style={styles.menuOption}>
            <Text style={{ color: colors.textSecondary }}>Cerrar</Text>
          </NavigationButton>
        </View>
      )}
      {creationHint && <Text accessibilityRole="alert" style={[styles.note, { color: colors.textSecondary }]}>{creationHint === 'movement' ? 'Nuevo registro' : creationHint === 'category' ? 'Nueva categoría' : 'Nueva cuenta'} en: {fullPath}. Botón orientativo; todavía no guarda datos.</Text>}
      <View style={[styles.navigationZone, { backgroundColor: colors.background, borderTopColor: surfaceBorder(colors) }]}>
      <NavigationButton colors={colors} accessibilityRole="button" accessibilityState={{ expanded: exploring }} onPress={() => setExploring(!exploring)} style={styles.toggle}>
        <View style={styles.navigationTitle}>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>{locationType}</Text>
          <Text style={{ color: colors.accent }}>{exploring ? 'Ocultar ▴' : 'Explorar ▾'}</Text>
        </View>
      </NavigationButton>
      {exploring && (
        <View style={styles.navigation}>
          <View style={styles.grid}>
            {children.map((child) => (
              <NavigationButton colors={colors} key={child.id} accessibilityRole="button" accessibilityLabel={`Abrir ${label(child)}`} onPress={() => go(child)}
                style={[styles.folder, { borderColor: surfaceBorder(colors), backgroundColor: colors.backgroundElement }]}>
                <Text style={[styles.folderName, { color: colors.text }]}>{label(child)}</Text>
                <Text style={{ color: colors.accent }}>›</Text>
              </NavigationButton>
            ))}
          </View>
          {!children.length && <Text style={{ color: colors.textSecondary }}>{route.length === MAX_GROUP_LEVELS ? 'Último nivel de navegación. Puedes registrar aquí.' : current.kind === 'account' ? 'Esta cuenta no tiene subniveles.' : 'Sin categorías ni cuentas dentro. Puedes registrar aquí.'}</Text>}
        </View>
      )}
      </View>
      </View>
      <View onLayout={(event) => setSummaryWidth(event.nativeEvent.layout.width)}
        style={[styles.summaryZone, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Resumen · {label(current)}</Text>
        {current.kind !== 'account' && (
          <View style={styles.scopes}>
            {[false, true].map((include) => (
              <NavigationButton colors={colors} key={String(include)} accessibilityRole="button" accessibilityState={{ selected: includeChildren === include }}
                onPress={() => setIncludeChildren(include)} style={[styles.scope, { borderColor: includeChildren === include ? colors.accent : colors.border,
                  backgroundColor: includeChildren === include ? colors.backgroundSelected : colors.backgroundElement }]}>
                <Text style={{ color: colors.text }}>{includeChildren === include ? '✓ ' : ''}{include ? 'Incluir subniveles' : 'Solo aquí'}</Text>
              </NavigationButton>
            ))}
          </View>
        )}
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{includeChildren && current.kind !== 'account' ? 'Esta ubicación y sus subniveles' : 'Solo esta ubicación'}</Text>
        <View style={styles.summaryValues}>
          {(account ? [
            { label: 'Total', value: account.total, color: colors.text },
            { label: 'Cerrado', value: account.closed, color: colors.textSecondary },
            { label: 'Pendiente', value: account.pending, color: financialColor(colors, current.kind === 'account' ? current.direction : 'neutral', account.pending) },
          ] : [
            { label: 'Por cobrar', value: pending.receivable, color: financialColor(colors, 'receivable', pending.receivable) },
            { label: 'Por pagar', value: pending.payable, color: financialColor(colors, 'payable', pending.payable) },
          ]).map((value) => (
            <View key={value.label} style={[styles.summaryValue, {
              flexBasis: Math.min(Math.max(100, money(value.value).length * 18 * fontScale), Math.max(100, summaryWidth - 34)),
            }]}>
              <Text style={[styles.caption, { color: colors.textSecondary }]}>{value.label}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <Text style={[styles.summaryAmount, { color: value.color }]}>{money(value.value)}</Text>
              </ScrollView>
            </View>
          ))}
        </View>
      </View>
      <View style={[styles.movements, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Movimientos · {movements.length}</Text>
        {!movements.length && <Text style={{ color: colors.textSecondary }}>No hay movimientos para este alcance.</Text>}
        {movements.map((movement) => {
          const origin = sampleGroup(movement.locationId);
          const colorKind = movement.kind === 'cargo' && origin.kind === 'account' ? origin.direction : 'closed';
          return (
            <View key={movement.id} style={[styles.movement, { borderColor: surfaceBorder(colors) }]}>
              <View style={styles.movementText}>
                <Text style={[styles.bodyText, { color: colors.text }]}>{movement.label}</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{movement.detail}</Text>
                <NavigationButton colors={colors} accessibilityRole="button" accessibilityLabel={`Abrir origen de ${movement.label}`} onPress={() => go(origin)} style={styles.origin}>
                  <Text style={[styles.caption, { color: colors.accent }]}>{locationPath(origin.id).map(label).join(' › ') || 'Inicio'}</Text>
                </NavigationButton>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{movement.date.split('-').reverse().join('/')}</Text>
              </View>
              <View style={styles.amount}>
                <Text style={{ color: financialColor(colors, colorKind, movement.amount), fontVariant: ['tabular-nums'] }}>{money(movement.amount)}</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{movement.kind === 'cargo' ? 'Cargo' : 'Cerrado'}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: 16 },
  headerZone: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  supertypes: { flexDirection: 'row', marginHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: 8 },
  supertype: { flex: 1, minHeight: 56, paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 2, justifyContent: 'center' },
  address: { gap: 8, padding: 12 },
  route: { width: '100%', minWidth: 0, minHeight: 48, justifyContent: 'center' },
  routeScroll: { width: '100%' },
  crumbs: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 6 },
  pathPart: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  crumb: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  placeholder: { fontStyle: 'italic', paddingHorizontal: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  iconAction: { width: 48, height: 48, padding: 0, alignItems: 'center', overflow: 'hidden' },
  actionText: { fontSize: 13 },
  create: { padding: 10, minHeight: 48, borderRadius: 10, borderWidth: 1, justifyContent: 'center' },
  note: { padding: 12 },
  creationMenu: { alignSelf: 'flex-end', width: '100%', maxWidth: 340, marginBottom: 12, borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  menuOption: { minHeight: 48, padding: 10, borderRadius: 8, gap: 4, justifyContent: 'center' },
  caption: { fontSize: FontSize.secondary, lineHeight: 20 },
  bodyText: { fontSize: FontSize.body },
  toggle: { paddingHorizontal: 16, paddingVertical: 8, minHeight: 48, justifyContent: 'center' },
  navigationZone: { borderTopWidth: StyleSheet.hairlineWidth },
  navigationTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  navigation: { paddingHorizontal: 12, paddingBottom: 12, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  folder: { minWidth: 120, flexBasis: 140, flexGrow: 1, maxWidth: 230, minHeight: 52, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, gap: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  folderName: { fontSize: FontSize.body, fontWeight: '500', flexShrink: 1 },
  summaryZone: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  summaryValues: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 4 },
  summaryValue: { flexGrow: 1, flexBasis: 80, gap: 6 },
  summaryAmount: { fontSize: FontSize.amount, fontWeight: '600', fontVariant: ['tabular-nums'] },
  movements: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  heading: { fontSize: FontSize.section, fontWeight: '600' },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scope: { minHeight: 48, padding: 10, borderWidth: 1, borderRadius: 10, justifyContent: 'center' },
  movement: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  movementText: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, gap: 6 },
  origin: { minHeight: 48, justifyContent: 'center' },
  amount: { alignItems: 'flex-end', gap: 6 },
});


