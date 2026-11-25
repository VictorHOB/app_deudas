import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFinanceSession, sessionId } from '@/contexts/finance-session';
import { debtTotals, debtVoided, financeTotals, isValid, personTotals, voidGroup, type Debt, type Operation } from '@/domain/finance';
import { moneyOverview } from '@/domain/money-overview';
import { formatDay, formatLocalStamp, formatMoney } from '@/domain/format';
import { BottomTabInset } from '@/constants/theme';
import { Border, Layout, Radius, Space, Typography, surfaceBorder } from '@/constants/visual-tokens';
import { ScreenHeading } from './screen-heading';
import { InteractivePressable } from './interactive-pressable';
import { FinanceForm, type FormTarget } from './finance-form';
import { ActionButton, Copy, Input, Select, Surface, Toggle, ui, useFinanceColors } from './finance-ui';

type Section = 'home' | 'people' | 'movements';
const titles: Record<Section, string> = { home: 'Inicio', people: 'Personas', movements: 'Movimientos' };
const kindLabels: Record<Operation['kind'], string> = { initial: 'Saldo inicial', income: 'Ingreso directo', expense: 'Gasto directo', opening: 'Apertura', increase: 'Ampliación', settle: 'Pago / Cobro', forgive: 'Condonación' };
const dateText = formatDay;
const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

export function FinanceWorkspace({ section }: { section: Section }) {
  const { state, commit, loading, loadError, saving } = useFinanceSession();
  const colors = useFinanceColors();
  const { width } = useWindowDimensions();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [form, setForm] = useState<FormTarget | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const [debtId, setDebtId] = useState<string | null>(null);
  const [operationId, setOperationId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [peopleFilter, setPeopleFilter] = useState('pending');
  const [movementFilter, setMovementFilter] = useState('all');
  const [notice, setNotice] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');
  const debt = state.debts.find(item => item.id === debtId);
  const person = state.people.find(item => item.id === personId);
  const operation = state.operations.find(item => item.id === operationId);
  const all = financeTotals(state);
  const ordered = [...state.operations].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate) || b.recordedAt.localeCompare(a.recordedAt) || b.id.localeCompare(a.id));
  const toTop = () => requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
  function openForm(target: FormTarget) { setForm(target); setNotice(''); toTop(); }
  function openDebt(id: string) { setDebtId(id); setOperationId(null); toTop(); }
  function openOperation(id: string) { setOperationId(id); setVoiding(false); setVoidReason(''); setVoidError(''); toTop(); }
  const goBack = useCallback(() => {
    if (form) { setForm(null); return true; }
    if (operationId) { setOperationId(null); return true; }
    if (debtId) { setDebtId(null); return true; }
    if (personId) { setPersonId(null); return true; }
    return false;
  }, [form, operationId, debtId, personId]);
  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', goBack);
    return () => sub.remove();
  }, [goBack]));
  function personName(op: Operation) {
    const linked = state.debts.find(item => item.id === op.debtId);
    return state.people.find(item => item.id === (linked?.personId ?? op.personId))?.name ?? (op.debtId ? 'Sin persona · Por motivo' : 'YO');
  }
  function cashLine(value: number, voided = false) { return voided ? `Mi dinero: sin efecto · Anulado (era ${value === 0 ? 'sin cambio' : `${value > 0 ? '+' : '−'}${formatMoney(Math.abs(value))}`})` : value === 0 ? 'Mi dinero: sin cambio' : `Mi dinero: ${value > 0 ? '+' : '−'}${formatMoney(Math.abs(value))}`; }
  function operationRows(operations: Operation[]) {
    return operations.length ? operations.map(op => {
      const linked = state.debts.find(item => item.id === op.debtId);
      const label = op.kind === 'settle' ? linked?.direction === 'receivable' ? 'Cobrado' : 'Pagado' : kindLabels[op.kind];
      return <InteractivePressable key={op.id} colors={colors} accessibilityRole="button" accessibilityLabel={`Ver movimiento: ${op.title}`} onPress={() => openOperation(op.id)}
        style={[styles.record, { borderColor: surfaceBorder(colors) }]}>
        <View style={ui.row}><View style={ui.grow}><Copy variant="cardTitle">{op.title}</Copy></View><Copy variant="value">{formatMoney(op.amount)}</Copy></View>
        <Copy variant="label" tone="textSecondary">{personName(op)} · {label}{op.kind === 'settle' && op.cash === 0 ? ' · Histórico sin afectación' : ''} · {dateText(op.effectiveDate)}{op.revisions?.length ? ' · Corregido' : ''}{op.voided ? ' · ANULADO' : ''}</Copy>
        {!!op.detail && <Text numberOfLines={2} style={[Typography.secondary, { color: colors.textSecondary }]}>{op.detail}</Text>}
        <Copy variant="label" tone={op.voided ? 'textSecondary' : op.cash > 0 ? 'income' : op.cash < 0 ? 'expense' : 'textSecondary'}>{cashLine(op.cash, !!op.voided)}</Copy>
      </InteractivePressable>;
    }) : <Copy tone="textSecondary">No hay movimientos en esta consulta.</Copy>;
  }
  function debtRows(debts: Debt[]) {
    return debts.length ? debts.map(item => {
      const totals = debtTotals(state, item.id);
      return <InteractivePressable key={item.id} colors={colors} accessibilityRole="button" accessibilityLabel={`Abrir pendiente: ${item.title}`} onPress={() => openDebt(item.id)}
        style={[styles.record, { borderColor: surfaceBorder(colors) }]}>
        <Copy variant="cardTitle">{item.title}</Copy>
        <Copy variant="label" tone="textSecondary">{state.people.find(p => p.id === item.personId)?.name ?? 'Sin persona'} · {debtVoided(state, item.id) ? 'Anulado' : totals.pending === 0 ? 'Saldado' : item.direction === 'receivable' ? 'Por cobrar' : 'Por pagar'}{item.mandatory ? ' · Obligatorio' : ''}</Copy>
        <Copy variant="result" tone={totals.pending === 0 ? 'textSecondary' : item.direction === 'receivable' ? 'income' : 'expense'}>{formatMoney(totals.pending)}</Copy>
        {!!item.dueDate && <Copy variant="label" tone="textSecondary">Fecha límite: {dateText(item.dueDate)} · Sin avisos automáticos</Copy>}
      </InteractivePressable>;
    }) : <Copy tone="textSecondary">No hay pendientes para esta consulta.</Copy>;
  }
  // Función (no componente): así el campo de texto no se vuelve a montar en cada pulsación.
  function voidPanel(target: Operation) {
    const group = voidGroup(state, target.id);
    const linked = state.debts.find(item => item.id === target.debtId);
    const cash = group.reduce((sum, op) => sum + op.cash, 0);
    if (!voiding) return <View style={ui.column}>
      <ActionButton label="Anular este movimiento" onPress={() => { setVoiding(true); setVoidError(''); }} />
      <Copy variant="label" tone="textSecondary">Anular es para registros equivocados: se conservan como evidencia pero dejan de contar. Una devolución real se registra como un movimiento nuevo.</Copy>
    </View>;
    return <View style={[ui.column, styles.voidBox, { borderColor: colors.expense }]}>
      <Copy variant="cardTitle">Anular movimiento</Copy>
      {group.length > 1 && <Copy>Se anularán juntos, porque se registraron en una sola acción: {group.map(op => `${op.title} (${formatMoney(op.amount)})`).join(' + ')}.</Copy>}
      <Copy tone={cash === 0 ? 'textSecondary' : cash > 0 ? 'expense' : 'income'}>Mi dinero: {cash === 0 ? 'sin cambio' : `${cash > 0 ? '−' : '+'}${formatMoney(Math.abs(cash))}`} · Disponible después: {formatMoney(all.current - cash)}</Copy>
      {!!linked && !group.some(op => op.kind === 'opening') && <Copy>Pendiente «{linked.title}» después: {formatMoney(debtTotals(state, linked.id).pending + group.reduce((sum, op) => sum + (op.kind === 'increase' ? -op.amount : op.kind === 'settle' || op.kind === 'forgive' ? op.amount : 0), 0))}</Copy>}
      {!!linked && group.some(op => op.kind === 'opening') && <Copy>El pendiente «{linked.title}» quedará anulado.</Copy>}
      <Input label="Motivo de la anulación" value={voidReason} onChangeText={setVoidReason} placeholder="Ej.: importe duplicado por error" />
      {!!voidError && <Text accessibilityRole="alert" style={[Typography.body, { color: colors.expense }]}>{voidError}</Text>}
      <View style={ui.row}>
        <ActionButton label="Cancelar" disabled={saving} onPress={() => { setVoiding(false); setVoidError(''); }} />
        <ActionButton label={saving ? 'Anulando…' : 'Confirmar anulación'} primary disabled={saving} onPress={async () => {
          const failure = await commit({ type: 'void', id: sessionId(), operationId: target.id, reason: voidReason, recordedAt: new Date().toISOString() });
          if (failure) { setVoidError(failure); return; }
          setVoiding(false); setVoidReason(''); setNotice('Movimiento anulado. Se conserva como evidencia y ya no cuenta en los saldos.');
        }} />
      </View>
    </View>;
  }
  function operationDetail() {
    if (!operation) return null;
    const linked = state.debts.find(item => item.id === operation.debtId);
    return <Surface>
      <Copy variant="section">{operation.title}</Copy>
      <Copy tone="textSecondary">{personName(operation)} · {kindLabels[operation.kind]}</Copy>
      <Copy variant="amount" tone={operation.voided ? 'textSecondary' : 'text'}>{formatMoney(operation.amount)}</Copy>
      {!!operation.voided && <Copy tone="expense">Anulado el {formatLocalStamp(operation.voided.at)} · {operation.voided.reason}</Copy>}
      <Copy tone={operation.voided ? 'textSecondary' : operation.cash > 0 ? 'income' : operation.cash < 0 ? 'expense' : 'textSecondary'}>{cashLine(operation.cash, !!operation.voided)}</Copy>
      <Copy>{operation.detail || 'Sin detalle adicional.'}</Copy>
      <Copy variant="secondary">Fecha del hecho: {dateText(operation.effectiveDate)}</Copy>
      <Copy variant="secondary">Registrado: {formatLocalStamp(operation.recordedAt)}</Copy>
      {linked && <><Copy variant="secondary">Pendiente: {linked.title} · Restante {formatMoney(debtTotals(state, linked.id).pending)}</Copy>
        <ActionButton label="Ver pendiente completo" primary onPress={() => openDebt(linked.id)} /></>}
      {operation.revisions?.map((revision, index) => <View key={index} style={ui.column}>
        <Copy variant="cardTitle">Corrección · {revision.title}</Copy><Copy>{formatMoney(revision.before)} → {formatMoney(revision.after)}</Copy>
        <Copy>{revision.detail}</Copy><Copy variant="label" tone="textSecondary">Registrada: {formatLocalStamp(revision.recordedAt)}</Copy>
      </View>)}
      {!operation.voided && voidPanel(operation)}
    </Surface>;
  }
  function debtDetail() {
    if (!debt) return null;
    const totals = debtTotals(state, debt.id);
    const opening = state.operations.find(op => op.debtId === debt.id && op.kind === 'opening');
    const voided = debtVoided(state, debt.id);
    return <>
      <Surface>
        <Copy variant="section">{debt.title}</Copy>
        <Copy tone="textSecondary">{state.people.find(item => item.id === debt.personId)?.name ?? 'Sin persona · Por motivo'} · {debt.direction === 'receivable' ? 'Por cobrar' : 'Por pagar'} · {voided ? 'Anulado' : totals.pending === 0 ? 'Saldado' : 'Abierto'}</Copy>
        <Copy variant="amount" tone={totals.pending === 0 ? 'textSecondary' : debt.direction === 'receivable' ? 'income' : 'expense'}>{formatMoney(totals.pending)}</Copy>
        <Copy variant="label" tone="textSecondary">Remanente actual</Copy>
        {!!opening?.detail && <Copy>{opening.detail}</Copy>}
        <Copy>Reconocido {formatMoney(totals.total)} · Cerrado {formatMoney(totals.closed)}</Copy>
        <Copy variant="secondary" tone="textSecondary">{debt.direction === 'receivable' ? 'Cobrado' : 'Pagado'} {formatMoney(totals.settled)} · Condonado {formatMoney(totals.forgiven)}</Copy>
        <Copy variant="label" tone="textSecondary">Origen: {dateText(opening?.effectiveDate ?? '')} · {debt.dueDate ? `Fecha límite: ${dateText(debt.dueDate)} (sin avisos)` : 'Sin fecha límite'}</Copy>
        {voided ? <Copy tone="expense">Pendiente anulado: su apertura fue un registro equivocado. Se conserva como evidencia y no cuenta en los saldos.</Copy> : <>
        {debt.direction === 'payable' && <>
          <Toggle label="Obligatorio · Todo el pendiente" value={debt.mandatory} onChange={async value => {
            const failure = await commit({ type: 'mandatory', id: sessionId(), debtId: debt.id, value });
            setNotice(failure ?? 'Marca guardada. Mi dinero no cambia.');
          }} />
          <Copy variant="label" tone="textSecondary">Solo lo pendiente marcado se resta en Después de obligaciones.</Copy>
        </>}
        <View style={ui.row}>
          {totals.pending > 0 ? <>
            <ActionButton label={debt.direction === 'receivable' ? 'Registrar cobro' : 'Registrar pago'} primary onPress={() => openForm({ kind: 'settle', debtId: debt.id })} />
            <ActionButton label="Ampliar deuda" onPress={() => openForm({ kind: 'increase', debtId: debt.id })} />
            <ActionButton label="Condonar sin dinero" onPress={() => openForm({ kind: 'forgive', debtId: debt.id })} />
          </> : <ActionButton label="Reabrir este pendiente" primary onPress={() => openForm({ kind: 'reopen', debtId: debt.id })} />}
          <ActionButton label="Corregir apertura" onPress={() => openForm({ kind: 'correct', debtId: debt.id })} />
        </View>
        <Copy variant="label" tone="textSecondary">Para quitar un pago o cobro equivocado, ábrelo en la historia y anúlalo.</Copy>
        </>}
      </Surface>
      <Surface><Copy variant="section">Historia de este pendiente</Copy>{operationRows(ordered.filter(op => op.debtId === debt.id))}</Surface>
    </>;
  }
  function personDetail() {
    if (!person) return null;
    const totals = personTotals(state, person.id);
    const linked = state.debts.filter(item => item.personId === person.id);
    const ids = new Set(linked.map(item => item.id));
    return <>
      <Surface>
        <Copy variant="section">{person.name}</Copy><Copy tone="textSecondary">{person.detail || 'Sin detalle adicional'}</Copy>
        <View style={ui.row}><Metric label="Te debe" amount={totals.receivable} tone="income" /><Metric label="Le debes" amount={totals.payable} tone="expense" /></View>
        <Copy variant="secondary">Neto informativo: {formatMoney(totals.receivable - totals.payable)}. Los sentidos no se compensan.</Copy>
        {totals.receivable === 0 && totals.payable === 0 && <Copy tone="textSecondary">Sin pendientes. Su persona e historial permanecen disponibles.</Copy>}
        <ActionButton label={`Nuevo movimiento para ${person.name}`} primary onPress={() => openForm({ kind: 'record', personId: personId ?? undefined })} />
      </Surface>
      <Surface><Copy variant="section">Pendientes e historial de asuntos</Copy>{debtRows(linked)}</Surface>
      <Surface><Copy variant="section">Movimientos de {person.name}</Copy>{operationRows(ordered.filter(op => op.personId === person.id || (!!op.debtId && ids.has(op.debtId))))}</Surface>
    </>;
  }
  function peopleView() {
    const people = state.people.filter(item => normalized(`${item.name} ${item.detail}`).includes(normalized(query)))
      .filter(item => { const totals = personTotals(state, item.id); return peopleFilter === 'all' || totals.receivable > 0 || totals.payable > 0; });
    return <>
      <View style={ui.row}><ActionButton label="Nueva persona" primary onPress={() => openForm({ kind: 'person' })} />
        <ActionButton label="Nuevo movimiento" onPress={() => openForm({ kind: 'record' })} /></View>
      <Input label="Buscar personas" value={query} onChangeText={setQuery} placeholder="Nombre, empresa o referencia" />
      <View style={ui.row}><ActionButton label="Con pendientes" selected={peopleFilter === 'pending'} onPress={() => setPeopleFilter('pending')} />
        <ActionButton label="Todas" selected={peopleFilter === 'all'} onPress={() => setPeopleFilter('all')} /></View>
      <Copy variant="label" tone="textSecondary">Las personas saldadas se conservan en Todas. Un neto cero no oculta pendientes de sentidos opuestos.</Copy>
      <View style={[styles.peopleGrid, width < 760 && styles.singleColumn]}>
        {people.map(item => {
          const totals = personTotals(state, item.id);
          return <View key={item.id} style={[styles.personCell, width < 760 && styles.singleCell]}><InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Ver persona: ${item.name}`}
            onPress={() => { setPersonId(item.id); toTop(); }} style={[ui.surface, { flexGrow: 1, backgroundColor: colors.backgroundElement, borderColor: surfaceBorder(colors) }]}>
            <Copy variant="section">{item.name} ›</Copy><Copy variant="secondary" tone="textSecondary">{item.detail || 'Sin detalle adicional'}</Copy>
            <View style={ui.row}><Metric label="Te debe" amount={totals.receivable} tone="income" /><Metric label="Le debes" amount={totals.payable} tone="expense" /></View>
            {totals.receivable === 0 && totals.payable === 0 && <Copy variant="label" tone="textSecondary">Sin pendientes · Historial conservado</Copy>}
          </InteractivePressable></View>;
        })}
      </View>
      {people.length === 0 && <Surface><Copy>No hay personas para esta búsqueda y filtro.</Copy><ActionButton label="Ver todas las personas" onPress={() => { setQuery(''); setPeopleFilter('all'); }} /></Surface>}
    </>;
  }
  function movementsView() {
    const search = normalized(query);
    const found = ordered.filter(op => {
      const linked = state.debts.find(item => item.id === op.debtId);
      const matches = normalized(`${op.title} ${op.detail} ${personName(op)} ${linked?.title ?? ''}`).includes(search);
      return matches && (movementFilter === 'all' || movementFilter === 'cash' && isValid(op) && op.cash !== 0 || movementFilter === 'nocash' && isValid(op) && op.cash === 0 || movementFilter === 'voided' && !isValid(op));
    });
    const pending = state.debts.filter(item => debtTotals(state, item.id).pending > 0)
      .filter(item => normalized(`${item.title} ${state.people.find(p => p.id === item.personId)?.name ?? ''}`).includes(search));
    return <>
      <View style={ui.row}><ActionButton label="Nuevo movimiento" primary onPress={() => openForm({ kind: 'record' })} /><ActionButton label="Nueva persona" onPress={() => openForm({ kind: 'person' })} /></View>
      <Input label="Buscar movimientos" value={query} onChangeText={setQuery} placeholder="Título, detalle o persona" />
      <View style={ui.row}>{[{ id: 'all', label: 'Todos' }, { id: 'cash', label: 'Con dinero' }, { id: 'nocash', label: 'Sin dinero' }, { id: 'pending', label: 'Pendientes' }, { id: 'voided', label: 'Anulados' }].map(option =>
        <ActionButton key={option.id} label={option.label} selected={movementFilter === option.id} onPress={() => setMovementFilter(option.id)} />)}</View>
      {movementFilter === 'pending' ? <Surface><Copy variant="section">Pendientes · {pending.length} {pending.length === 1 ? 'asunto' : 'asuntos'}</Copy>
        <Copy variant="label" tone="textSecondary">Resumen actual por ID; no son nuevos movimientos.</Copy>{debtRows(pending)}</Surface>
        : <Surface><Copy variant="section">Historial · {found.length} {found.length === 1 ? 'movimiento' : 'movimientos'}</Copy>
          <Copy variant="label" tone="textSecondary">Cada fila es un hecho. Abrir una deuda no significa haberla pagado.</Copy>{operationRows(found)}</Surface>}
    </>;
  }
  if (loading || loadError) {
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <Surface>
        <Copy variant="section">
          {loading ? 'Cargando tus datos…' : 'No se pudieron cargar los datos'}
        </Copy>

        {!!loadError && (
          <Copy tone="expense">{loadError}</Copy>
        )}

        {!!loadError && (
          <Copy>
            Recarga la aplicación para volver a intentarlo.
          </Copy>
        )}
      </Surface>
    </SafeAreaView>
  );
}
  let body: ReactNode;
  if (form) {
    body = (
      <FinanceForm
        key={`${form.kind}-${form.debtId ?? ''}-${form.personId ?? ''}`}
        target={form}
        onCancel={() => setForm(null)}
        onSaved={() => {
          if (form.kind === 'person') {
            setPeopleFilter('all');
            setQuery('');
          }

          setNotice(form.kind === 'person' ? 'Persona guardada.' : 'Guardado en este dispositivo.');

          setForm(null);
          toTop();
        }}
      />
    );
  }
  else if (operation) body = operationDetail();
  else if (debt) body = debtDetail();
  else if (person) body = personDetail();
  else if (section === 'people') body = peopleView();
  else if (section === 'movements') body = movementsView();
  else body = <>
    <View style={ui.row}><ActionButton label="Nuevo movimiento" primary onPress={() => openForm({ kind: 'record' })} /><ActionButton label="Nueva persona" onPress={() => openForm({ kind: 'person' })} /></View>
    <HomeOverview />
    <Surface><Copy variant="section">Últimos movimientos</Copy>{operationRows(ordered.slice(0, 5))}</Surface>
  </>;
  return <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: Platform.OS === 'web' ? width < 600 ? 140 : Layout.webHeaderClearance : Space.sm }]}>
      <ScreenHeading title={titles[section]} subtitle="Deudas y finanzas personales · Guardado en este dispositivo" colors={colors} />
      {!!notice && <Text accessibilityLiveRegion="polite" style={[Typography.secondary, { color: colors.accent }]}>{notice}</Text>}
      {!!(form || person || debt || operation) && <ActionButton label="← Volver" onPress={() => { goBack(); toTop(); }} />}
      {body}
      <Copy variant="label" tone="textSecondary">USD · {formatMoney(all.current)} disponibles</Copy>
    </ScrollView>
  </SafeAreaView>;
}

function Metric({ label, amount, tone = 'text' }: { label: string; amount: number; tone?: 'text' | 'income' | 'expense' | 'textSecondary' }) {
  return <View style={[ui.column, { flexGrow: 1, gap: Space.xxs }]}><Copy variant="label" tone="textSecondary">{label}</Copy><Copy variant="result" tone={amount === 0 ? 'textSecondary' : tone}>{formatMoney(amount)}</Copy></View>;
}

function HomeOverview() {
  const { state } = useFinanceSession();
  const colors = useFinanceColors();
  const { width, fontScale } = useWindowDimensions();
  const all = financeTotals(state);
  const [moneyMode, setMoneyMode] = useState('current');
  const [mandatoryMode, setMandatoryMode] = useState('pending');
  const [thirdMode, setThirdMode] = useState('balance');
  const [focus, setFocus] = useState('money');
  const moneyModes = moneyOverview(state);
  const selectedMoney = moneyModes.find(mode => mode.value === moneyMode)!;
  const marked = state.debts.filter(debt => debt.direction === 'payable' && debt.mandatory).reduce((sum, debt) => {
    const totals = debtTotals(state, debt.id); return { total: sum.total + totals.total, closed: sum.closed + totals.closed, pending: sum.pending + totals.pending };
  }, { total: 0, closed: 0, pending: 0 });
  const mandatoryAmount = mandatoryMode === 'total' ? marked.total : mandatoryMode === 'closed' ? marked.closed : marked.pending;
  const thirdAmount = thirdMode === 'receivable' ? all.receivable : thirdMode === 'payable' ? all.payable : all.receivable - all.payable;
  // Importes largos necesitan el ancho completo en teléfono; no partir centavos entre líneas.
  const paired = width >= 360 && fontScale <= 1.3 && [mandatoryAmount, thirdAmount].every(value => formatMoney(value).length <= 10);
  function card(id: string, title: string, amount: number, caption: string, tone: 'text' | 'income' | 'expense' | 'textSecondary', selector: ReactNode, calculation?: ReactNode) {
    return <View style={[styles.summaryCard, { borderColor: focus === id ? colors.accent : surfaceBorder(colors), backgroundColor: colors.backgroundElement }]}>
      <InteractivePressable colors={colors} accessibilityRole="button" accessibilityLabel={`Ver resumen: ${title}`} accessibilityState={{ selected: focus === id }}
        onPress={() => setFocus(id)} style={styles.cardBody}>
        <Text style={[Typography.cardTitle, { minHeight: Math.ceil(44 * fontScale), color: colors.text }]}>{title}{focus === id ? ' ✓' : ''}</Text>
        <Copy variant="amountCompact" tone={amount === 0 ? 'textSecondary' : tone}>{formatMoney(amount)}</Copy>
        {calculation}
        <Text style={[Typography.secondary, { minHeight: Math.ceil(40 * fontScale), color: colors.textSecondary }]}>{caption}</Text>
      </InteractivePressable>
      {selector}
    </View>;
  }
  const obligatory = card('mandatory', 'Pagos obligatorios', mandatoryAmount, mandatoryMode === 'pending' ? 'Remanente por pagar' : mandatoryMode === 'closed' ? 'Resuelto, con o sin dinero' : 'Total reconocido', mandatoryMode === 'closed' ? 'textSecondary' : 'expense',
    <Select compact label="Modo de pagos obligatorios" value={mandatoryMode} onChange={setMandatoryMode} options={[{ value: 'pending', label: 'Pendiente' }, { value: 'closed', label: 'Cerrado' }, { value: 'total', label: 'Total' }]} />);
  const money = card('money', 'YO · Mi dinero', selectedMoney.amount, moneyMode === 'current' ? 'Dinero disponible · Hechos realizados' : moneyMode === 'debtsSettled' ? 'Estimación · Sin descontar obligaciones' : moneyMode === 'ifBoth' ? 'Estimación · Incluye todas las obligaciones' : 'Estimación · No registra pagos ni cobros', selectedMoney.amount < 0 ? 'expense' : 'text',
    <Select compact label="Modo de Mi dinero" value={moneyMode} onChange={setMoneyMode} options={moneyModes} />,
    <View style={[styles.calculation, { borderColor: surfaceBorder(colors) }]}>
      <Copy variant="label" tone="accent">{selectedMoney.label}</Copy>
      {selectedMoney.terms.map(term => <View key={term.label} style={styles.calculationTerm}>
        <Text style={[Typography.label, styles.calculationLabel, { color: colors.textSecondary }]}>{term.label}</Text>
        <Text selectable style={[Typography.secondary, styles.calculationValue, { color: colors.text }]}>{term.sign} {formatMoney(term.amount)}</Text>
      </View>)}
    </View>);
  const third = card('third', 'Por pagar y cobrar', thirdAmount, thirdMode === 'balance' ? thirdAmount === 0 && (all.receivable || all.payable) ? 'Neto cero · Hay pendientes' : 'Neto informativo' : 'Remanente actual', thirdMode === 'payable' || thirdAmount < 0 ? 'expense' : 'income',
    <Select compact label="Modo de pendientes" value={thirdMode} onChange={setThirdMode} options={[{ value: 'balance', label: 'Balance' }, { value: 'receivable', label: 'Por cobrar' }, { value: 'payable', label: 'Por pagar' }]} />);
  return <>
    {width >= 960 && fontScale <= 1.3 ? <View style={styles.summaryRow}><View style={ui.grow}>{money}</View><View style={ui.grow}>{obligatory}</View><View style={ui.grow}>{third}</View></View>
      : <View style={ui.column}>{money}<View style={[styles.summaryRow, !paired && styles.singleColumn]}><View style={paired ? ui.grow : undefined}>{obligatory}</View><View style={paired ? ui.grow : undefined}>{third}</View></View></View>}
    <Surface>
      <Copy variant="section">Resumen · {focus === 'money' ? 'Mi dinero' : focus === 'mandatory' ? 'Pagos obligatorios' : 'Por pagar y cobrar'}</Copy>
      {focus === 'money' ? <>
        <Copy>{selectedMoney.label}: {formatMoney(selectedMoney.amount)}</Copy>
        <Copy variant="secondary" tone="textSecondary">Actual {formatMoney(all.current)} · Por cobrar {formatMoney(all.receivable)} · Por pagar {formatMoney(all.payable)} · De ellos, obligatorios {formatMoney(all.mandatory)}</Copy>
        <Copy variant="label" tone="textSecondary">Las estimaciones no registran pagos. Obligatorios ya está incluido en Por pagar y no se resta dos veces.</Copy>
      </> : focus === 'mandatory' ? <>
        <Copy>Total {formatMoney(marked.total)} · Cerrado {formatMoney(marked.closed)} · Pendiente {formatMoney(marked.pending)}</Copy>
        <Copy variant="label" tone="textSecondary">La marca corresponde al pendiente completo. Solo el remanente por pagar afecta Después de obligaciones.</Copy>
      </> : <>
        <View style={ui.row}><Metric label="Por cobrar" amount={all.receivable} tone="income" /><Metric label="Por pagar" amount={all.payable} tone="expense" /></View>
        <Copy variant="label" tone="textSecondary">Neto {formatMoney(all.receivable - all.payable)}. No compensa deudas. Incluye pagos obligatorios una sola vez.</Copy>
      </>}
    </Surface>
  </>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: Layout.contentWidth, alignSelf: 'center', padding: Platform.OS === 'web' ? Space.lg : Space.md, paddingBottom: BottomTabInset + Space.xl, gap: Space.md },
  voidBox: { borderWidth: Border.regular, borderRadius: Radius.small, padding: Space.sm },
  record: { borderTopWidth: Border.regular, paddingVertical: Space.sm, gap: Space.xxs, borderRadius: Radius.small },
  peopleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  personCell: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
  singleColumn: { flexDirection: 'column', flexWrap: 'nowrap' },
  singleCell: { flexBasis: 'auto', flexGrow: 0, width: '100%' },
  summaryRow: { flexDirection: 'row', gap: Space.sm, alignItems: 'stretch' },
  summaryCard: { flex: 1, padding: Space.sm, gap: Space.xs, borderRadius: Radius.surface, borderWidth: Border.regular },
  cardBody: { flexGrow: 1, gap: Space.xs, borderRadius: Radius.small },
  calculation: { borderTopWidth: Border.regular, paddingTop: Space.xs, gap: Space.xxs },
  calculationTerm: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Space.xxs },
  calculationLabel: { flexGrow: 1, flexShrink: 1, flexBasis: '50%' },
  calculationValue: { flexShrink: 1, fontVariant: ['tabular-nums'] },
});
