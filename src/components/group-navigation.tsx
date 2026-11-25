import { useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { InteractivePressable as NavigationButton } from './interactive-pressable';

import { formatMoney } from '@/constants/general-preview';
import { allMovements, cashTotals, movementStatus } from '@/constants/finance-preview';
import { accountTotals, groupChildren, groupPath, groupTotals, locatedMovements, locationPath, MAX_GROUP_LEVELS, sampleGroup, type SampleGroup } from '@/constants/group-layout-preview';
import { financialColor, type ReviewColors } from '@/constants/palettes';
import { Border, ControlSize, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';

type Props = { current: SampleGroup; colors: ReviewColors; openGroup: (group: SampleGroup) => void; stressTest?: boolean };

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
  const ownMoney = current.id === 'dinero';
  const available = cashTotals(allMovements()).current;
  const cashChange = cashTotals(movements).current;
  const signedMoney = (amount: number) => amount === 0 ? 'Sin cambio' : `${amount > 0 ? '+' : '−'}${money(Math.abs(amount))}`;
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
            <Text style={{ ...Typography.secondary, color: supertype?.id === id ? colors.accent : colors.textSecondary,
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
                {index > 0 && <Text style={[Typography.secondary, { color: colors.textSecondary }]}>›</Text>}
                <NavigationButton colors={colors} accessibilityRole="button" accessibilityLabel={`Ir a ${label(group)}`}
                  accessibilityState={{ selected: index === route.length - 1 }} onPress={() => go(group)}
                  style={[styles.crumb, { maxWidth: routeWidth > 0 ? Math.max(120, routeWidth - 16) : undefined,
                    backgroundColor: colors.backgroundSelected, borderColor: colors.border }]}>
                  <Text style={[Typography.secondary, { color: colors.accent }]}>{label(group)}</Text>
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
              <Text style={[Typography.secondary, { color: colors.accent }]}>{kind === 'category' ? 'Nueva categoría' : 'Nueva cuenta'}</Text>
              <Text style={[styles.caption, { color: colors.textSecondary }]}>{kind === 'category' ? 'Organiza registros y cuentas.' : 'Agrupa movimientos de un mismo asunto.'}</Text>
            </NavigationButton>
          ))}
          <NavigationButton colors={colors} accessibilityRole="button" onPress={() => setCreationMenu(false)} style={styles.menuOption}>
            <Text style={[Typography.secondary, { color: colors.textSecondary }]}>Cerrar</Text>
          </NavigationButton>
        </View>
      )}
      {creationHint && <Text accessibilityRole="alert" style={[styles.note, { color: colors.textSecondary }]}>{creationHint === 'movement' ? 'Nuevo registro' : creationHint === 'category' ? 'Nueva categoría' : 'Nueva cuenta'} en: {fullPath}. Botón orientativo; todavía no guarda datos.</Text>}
      <View style={[styles.navigationZone, { backgroundColor: colors.background, borderTopColor: surfaceBorder(colors) }]}>
      <NavigationButton colors={colors} accessibilityRole="button" accessibilityState={{ expanded: exploring }} onPress={() => setExploring(!exploring)} style={styles.toggle}>
        <View style={styles.navigationTitle}>
          <Text style={[styles.caption, { color: colors.textSecondary }]}>{locationType}</Text>
          <Text style={[Typography.secondary, { color: colors.accent }]}>{exploring ? 'Ocultar ▴' : 'Explorar ▾'}</Text>
        </View>
      </NavigationButton>
      {exploring && (
        <View style={styles.navigation}>
          <View style={styles.grid}>
            {children.map((child) => (
              <NavigationButton colors={colors} key={child.id} accessibilityRole="button" accessibilityLabel={`Abrir ${label(child)}`} onPress={() => go(child)}
                style={[styles.folder, { borderColor: surfaceBorder(colors), backgroundColor: colors.backgroundElement }]}>
                <Text style={[styles.folderName, { color: colors.text }]}>{label(child)}</Text>
                <Text style={[Typography.secondary, { color: colors.accent }]}>›</Text>
              </NavigationButton>
            ))}
          </View>
          {!children.length && <Text style={[Typography.secondary, { color: colors.textSecondary }]}>{route.length === MAX_GROUP_LEVELS ? 'Último nivel de navegación. Puedes registrar aquí.' : current.kind === 'account' ? 'Esta cuenta no tiene subniveles.' : 'Sin categorías ni cuentas dentro. Puedes registrar aquí.'}</Text>}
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
                <Text style={[Typography.body, { color: colors.text }]}>{includeChildren === include ? '✓ ' : ''}{include ? 'Incluir subniveles' : 'Solo aquí'}</Text>
              </NavigationButton>
            ))}
          </View>
        )}
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {ownMoney ? 'Saldo global de todas tus cuentas. El alcance seleccionado filtra el historial.'
            : account ? 'Total = cerrado + pendiente. Cerrado incluye pagos, cobros y condonaciones.'
              : `${includeChildren ? 'Esta ubicación y sus subniveles' : 'Solo esta ubicación'} · Pendientes`}
        </Text>
        <View style={styles.summaryValues}>
          {(account ? [
            { label: 'Total', value: account.total, color: colors.text },
            { label: 'Cerrado', value: account.closed, color: colors.textSecondary },
            { label: 'Pendiente', value: account.pending, color: financialColor(colors, current.kind === 'account' ? current.direction : 'neutral', account.pending) },
          ] : ownMoney ? [
            { label: 'Dinero disponible', value: available, color: financialColor(colors, 'neutral', available) },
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
        {account && (
          <View style={styles.settlement}>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>
              Dentro de cerrado: {current.kind === 'account' && current.direction === 'receivable' ? 'cobrado' : 'pagado'} {money(account.settled)} + condonado {money(account.forgiven)}.
            </Text>
            <Text style={[styles.caption, { color: colors.textSecondary }]}>Efecto de esta cuenta en Mi dinero: {signedMoney(cashChange)}.</Text>
          </View>
        )}
      </View>
      <View style={[styles.movements, { backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
        <Text style={[styles.heading, { color: colors.text }]}>Movimientos · {movements.length}</Text>
        {!movements.length && <Text style={[Typography.secondary, { color: colors.textSecondary }]}>No hay movimientos para este alcance.</Text>}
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
                <Text style={[Typography.value, { color: financialColor(colors, colorKind, movement.amount) }]}>{money(movement.amount)}</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>{movementStatus(movement)}</Text>
                <Text style={[styles.caption, { color: colors.textSecondary }]}>Mi dinero: {signedMoney(movement.cashChange)}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: Space.md },
  headerZone: { borderWidth: Border.regular, borderRadius: Radius.surface, overflow: 'hidden' },
  supertypes: { flexDirection: 'row', marginHorizontal: Space.sm, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: Space.xs },
  supertype: { flex: 1, minHeight: ControlSize.compact, paddingVertical: Space.xs, paddingHorizontal: Space.xxs, borderBottomWidth: Border.selected, justifyContent: 'center' },
  address: { gap: Space.xs, padding: Space.sm },
  route: { width: '100%', minWidth: 0, minHeight: ControlSize.touch, justifyContent: 'center' },
  routeScroll: { width: '100%' },
  crumbs: { flexDirection: 'row', alignItems: 'center', minHeight: ControlSize.touch, gap: Space.xs },
  pathPart: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  crumb: { minHeight: ControlSize.touch, justifyContent: 'center', paddingHorizontal: Space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.small },
  placeholder: { fontStyle: 'italic', paddingHorizontal: Space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Space.xs },
  iconAction: { width: ControlSize.touch, height: ControlSize.touch, padding: Space.none, alignItems: 'center', overflow: 'hidden' },
  actionText: { ...Typography.label },
  create: { padding: Space.sm, minHeight: ControlSize.touch, borderRadius: Radius.control, borderWidth: Border.regular, justifyContent: 'center' },
  note: { padding: Space.sm },
  creationMenu: { alignSelf: 'flex-end', width: '100%', maxWidth: 340, marginBottom: Space.sm, borderWidth: Border.regular, borderRadius: Radius.surface, padding: Space.sm, gap: Space.xxs },
  menuOption: { minHeight: ControlSize.touch, padding: Space.sm, borderRadius: Radius.small, gap: Space.xxs, justifyContent: 'center' },
  caption: { ...Typography.secondary },
  bodyText: { ...Typography.body },
  toggle: { paddingHorizontal: Space.md, paddingVertical: Space.xs, minHeight: ControlSize.touch, justifyContent: 'center' },
  navigationZone: { borderTopWidth: StyleSheet.hairlineWidth },
  navigationTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: Space.xs },
  navigation: { paddingHorizontal: Space.sm, paddingBottom: Space.sm, gap: Space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  folder: { minWidth: 120, flexBasis: 140, flexGrow: 1, maxWidth: 230, minHeight: ControlSize.row, borderWidth: Border.regular, borderRadius: Radius.control, paddingHorizontal: Space.sm, paddingVertical: Space.xs, gap: Space.xs, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  folderName: { ...Typography.body, fontWeight: '500', flexShrink: 1 },
  summaryZone: { borderWidth: Border.regular, borderRadius: Radius.surface, padding: Space.md, gap: Space.sm },
  summaryValues: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md, paddingTop: Space.xxs },
  summaryValue: { flexGrow: 1, flexBasis: 80, gap: Space.xs },
  settlement: { gap: Space.xs },
  summaryAmount: { ...Typography.amount },
  movements: { borderWidth: Border.regular, borderRadius: Radius.surface, padding: Space.md, gap: Space.sm },
  heading: { ...Typography.section },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs },
  scope: { minHeight: ControlSize.touch, padding: Space.sm, borderWidth: Border.regular, borderRadius: Radius.control, justifyContent: 'center' },
  movement: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, paddingVertical: Space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  movementText: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, gap: Space.xs },
  origin: { minHeight: ControlSize.touch, justifyContent: 'center' },
  amount: { alignItems: 'flex-end', gap: Space.xs },
});


