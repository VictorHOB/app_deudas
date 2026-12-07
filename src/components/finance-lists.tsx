import { useContext } from 'react';
import { View } from 'react-native';

import { useFinanceSession } from '@/contexts/finance-session';
import { creationPair, debtTotals, debtVoided, sharedParts, sourceOf, transferParts, type Debt, type FinanceState, type Operation } from '@/domain/finance';
import { formatDay, formatMoney } from '@/domain/format';
import { useUniverse } from '@/hooks/use-universe';
import { Badge, Copy, ListRow, ui } from './finance-ui';
import { ScreenTitle } from './screen-frame';

const kindLabels: Record<Operation['kind'], string> = { initial: 'Saldo inicial', income: 'Entrada', expense: 'Salida', opening: 'Inicio de la deuda', increase: 'Ampliación', settle: 'Cobro / Pago', forgive: 'Perdón de deuda' };
export const signed = (cents: number) => `${cents > 0 ? '+' : '−'}${formatMoney(Math.abs(cents))}`;

export function personNameOf(state: FinanceState, op: Operation) {
  const linked = state.debts.find(item => item.id === op.debtId);
  return state.people.find(item => item.id === (linked?.personId ?? op.personId))?.name ?? (op.debtId ? 'Sin persona' : sourceNameOf(state, op) ?? 'Mi dinero');
}
/** Nombre de la fuente del movimiento; solo cuando hay más de una (con una sola, todo es Mi dinero). */
export function sourceNameOf(state: FinanceState, op: Operation) {
  const id = sourceOf(op);
  return state.sources.length > 1 && id ? state.sources.find(source => source.id === id)?.name : undefined;
}
export function kindLabelOf(state: FinanceState, op: Operation) {
  if (transferParts(state, op).length) return 'Transferencia';
  if (op.purpose === 'adjust') return 'Actualización de saldo';
  if ((op.kind === 'income' || op.kind === 'expense') && op.cash === 0) return `${kindLabels[op.kind]} histórica`;
  if (op.kind === 'settle' && creationPair(state, op).length) return 'Devuelto al registrar';
  if (op.kind !== 'settle') return kindLabels[op.kind];
  return state.debts.find(item => item.id === op.debtId)?.direction === 'receivable' ? 'Cobro' : 'Pago';
}
export type GroupKind = 'single' | 'payment' | 'offset' | 'shared' | 'transfer';
/**
 * Registro de varias partes hecho en una sola acción: un cobro/pago repartido, un cruce de cuentas
 * (cobros y pagos sin dinero a la vez) o un gasto compartido (varias deudas y, quizá, mi gasto).
 */
export function groupOf(state: FinanceState, op: Operation): { kind: GroupKind; parts: Operation[] } {
  const transfer = transferParts(state, op);
  if (transfer.length) return { kind: 'transfer', parts: [...transfer].sort((a, b) => a.cash - b.cash) };
  if (op.kind === 'settle') {
    const parts = state.operations.filter(item => item.commandId === op.commandId && item.kind === 'settle');
    if (parts.length < 2) return { kind: 'single', parts: [op] };
    const directions = new Set(parts.map(item => state.debts.find(debt => debt.id === item.debtId)?.direction));
    return { kind: directions.size > 1 ? 'offset' : 'payment', parts };
  }
  if (op.kind === 'opening' || op.kind === 'expense') {
    const parts = sharedParts(state, op.commandId);
    if (parts.length) return { kind: 'shared', parts };
  }
  return { kind: 'single', parts: [op] };
}
export const paymentParts = (state: FinanceState, op: Operation) => groupOf(state, op).parts;

/** Resumen de un gasto compartido: quién pagó, lo que me deben, lo que debo y mi parte. */
export function sharedSummary(state: FinanceState, parts: Operation[]) {
  const debtOf = (op: Operation) => state.debts.find(debt => debt.id === op.debtId);
  const payable = parts.find(op => op.kind === 'opening' && debtOf(op)?.direction === 'payable');
  const receivables = parts.filter(op => op.kind === 'opening' && debtOf(op)?.direction === 'receivable');
  const owedToMe = receivables.reduce((sum, op) => sum + op.amount, 0);
  const expense = parts.find(op => op.kind === 'expense');
  const myShare = payable ? payable.amount - owedToMe : expense?.amount ?? 0;
  const payer = payable ? state.people.find(person => person.id === debtOf(payable)?.personId)?.name ?? 'Otra persona' : 'Yo';
  const collected = receivables.reduce((sum, op) => sum + (op.debtId ? debtTotals(state, op.debtId).closed : 0), 0);
  return { payable, receivables, owedToMe, myShare, payer, collected, headline: payable ? payable.amount : owedToMe + myShare };
}
const groupLabel = (kind: GroupKind, count: number) => kind === 'payment' ? ` · repartido en ${count} deudas`
  : kind === 'offset' ? ` · ${count} deudas` : kind === 'shared' ? ` · ${count} partes` : '';

/** Un solo número por movimiento: con signo y color si movió dinero; gris si no. */
export function MovementAmount({ op, cash, total, variant = 'value' }: { op: Operation; cash?: number; total?: number; variant?: 'value' | 'amount' }) {
  const value = cash ?? op.cash;
  const amount = total ?? (cash !== undefined ? Math.abs(cash) : op.amount);
  if (op.voided) return <Copy variant={variant} tone="textSecondary" strike>{formatMoney(amount)}</Copy>;
  if (value !== 0) return <Copy variant={variant} tone={value > 0 ? 'income' : 'expense'}>{signed(value)}</Copy>;
  return <Copy variant={variant} tone="textSecondary">{formatMoney(amount)}</Copy>;
}

/** El importe de MovementAmount dicho en texto: «entró $25,00», «salió $10,00» o «$5,00, sin mover dinero» (para el lector de pantalla). */
export function movementAmountText(op: Operation, cash?: number, total?: number) {
  const value = cash ?? op.cash;
  const amount = total ?? (cash !== undefined ? Math.abs(cash) : op.amount);
  if (op.voided) return formatMoney(amount);
  if (value !== 0) return `${value > 0 ? 'entró' : 'salió'} ${formatMoney(Math.abs(value))}`;
  return `${formatMoney(amount)}, sin mover dinero`;
}

/**
 * Lista de movimientos. Oculta los anulados salvo que se pidan.
 * Con `collapse`, un cobro/pago repartido se muestra como una sola fila.
 */
export function OperationList({ operations, showVoided = false, collapse = true, hidePerson = false }: { operations: Operation[]; showVoided?: boolean; collapse?: boolean; hidePerson?: boolean }) {
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const from = useContext(ScreenTitle);
  const visible = operations.filter(op => showVoided ? !!op.voided : !op.voided);
  const seen = new Set<string>();
  const listed = new Set(visible.map(op => op.id));
  // Solo se agrupan las partes que están en esta lista (en la ficha de una persona se ve su parte).
  const partsOf = (op: Operation) => {
    const group = groupOf(state, op);
    const parts = group.parts.filter(item => listed.has(item.id));
    return parts.length > 1 ? { kind: group.kind, parts } : { kind: 'single' as const, parts: [op] };
  };
  const rows = visible.filter(op => {
    if (!collapse || partsOf(op).parts.length < 2) return true;
    if (seen.has(op.commandId)) return false;
    seen.add(op.commandId);
    return true;
  });
  if (!rows.length) return <Copy tone="textSecondary">{showVoided ? 'No hay movimientos anulados.' : 'Nada por aquí todavía.'}</Copy>;
  return <>{rows.map(op => {
    const group = collapse ? partsOf(op) : { kind: 'single' as const, parts: [op] };
    const parts = group.parts;
    const grouped = parts.length > 1;
    const cash = grouped ? parts.reduce((sum, item) => sum + item.cash, 0) : undefined;
    const total = grouped && cash === 0 ? group.kind === 'transfer' ? parts[0].amount : group.kind === 'shared' ? sharedSummary(state, parts).headline
      : parts.filter(item => group.kind === 'payment' || state.debts.find(debt => debt.id === item.debtId)?.direction === 'receivable').reduce((sum, item) => sum + item.amount, 0) : undefined;
    const detail = group.kind === 'transfer' ? `${transferRoute(state, parts)} · Transferencia`
      : `${hidePerson ? '' : `${grouped && group.kind === 'shared' ? 'Varias personas' : personNameOf(state, op)} · `}${group.kind === 'shared' ? 'Gasto compartido' : group.kind === 'offset' ? 'Cruce de cuentas' : kindLabelOf(state, op)}${grouped ? groupLabel(group.kind, parts.length) : ''}`;
    // TalkBack/VoiceOver leen la fila entera: título, importe, detalle y fecha (A3, revisión móvil 07/12).
    const spoken = `${op.title}, ${movementAmountText(op, cash, total)}. ${detail}, ${formatDay(op.effectiveDate)}${op.voided ? '. Anulado' : ''}${op.revisions?.length ? '. Editado' : ''}`;
    return <ListRow key={op.id} label={spoken} onPress={() => universe.openOperation(op.id, from)}>
      <View style={[ui.row, { flexWrap: 'nowrap' }]}><View style={ui.grow}><Copy variant="cardTitle">{op.title}</Copy></View><MovementAmount op={op} cash={cash} total={total} /></View>
      <Copy variant="label" tone="textSecondary">{detail} · {formatDay(op.effectiveDate)}</Copy>
      {(op.voided || op.revisions?.length) && <View style={ui.row}>
        {!!op.voided && <Badge label="Anulado" tone="danger" />}
        {!!op.revisions?.length && <Badge label="Editado" />}
      </View>}
    </ListRow>;
  })}</>;
}

export function DebtList({ debts, hidePerson = false }: { debts: Debt[]; hidePerson?: boolean }) {
  const { state } = useFinanceSession();
  const universe = useUniverse();
  const from = useContext(ScreenTitle);
  const visible = debts.filter(item => !debtVoided(state, item.id));
  if (!visible.length) return <Copy tone="textSecondary">No hay nada pendiente.</Copy>;
  return <>{visible.map(item => {
    const totals = debtTotals(state, item.id);
    const who = hidePerson ? '' : `${state.people.find(p => p.id === item.personId)?.name ?? 'Sin persona'}, `;
    const spoken = totals.pending === 0 ? `${item.title}: ${who}saldada`
      : `${item.title}: ${who}${item.direction === 'receivable' ? 'me debe' : 'le debo'} ${formatMoney(totals.pending)}${item.dueDate ? `. Vence ${formatDay(item.dueDate)}` : ''}${item.mandatory ? '. Obligatorio' : ''}`;
    return <ListRow key={item.id} label={spoken} onPress={() => universe.openDebt(item.id, from)}>
      <View style={[ui.row, { flexWrap: 'nowrap' }]}>
        <View style={ui.grow}><Copy variant="cardTitle">{item.title}</Copy></View>
        <Copy variant="value" tone={totals.pending === 0 ? 'textSecondary' : item.direction === 'receivable' ? 'income' : 'expense'}>{formatMoney(totals.pending)}</Copy>
      </View>
      <Copy variant="label" tone="textSecondary">{hidePerson ? '' : `${state.people.find(p => p.id === item.personId)?.name ?? 'Sin persona'} · `}{item.direction === 'receivable' ? 'Me debe' : 'Debo'}{item.dueDate ? ` · Vence ${formatDay(item.dueDate)}` : ''}</Copy>
      {(totals.pending === 0 || item.mandatory) && <View style={ui.row}>
        {totals.pending === 0 && <Badge label="Saldada" tone="income" />}
        {item.mandatory && <Badge label="Obligatorio" tone="expense" />}
      </View>}
    </ListRow>;
  })}</>;
}

/** «Banco → Efectivo» para las dos partes de una transferencia (la salida va primero). */
export function transferRoute(state: FinanceState, parts: Operation[]) {
  const name = (op?: Operation) => state.sources.find(source => source.id === (op && sourceOf(op)))?.name ?? '?';
  return `${name(parts.find(op => op.cash < 0))} → ${name(parts.find(op => op.cash > 0))}`;
}

export const sortedOperations = (operations: Operation[]) => [...operations].sort((a, b) =>
  b.effectiveDate.localeCompare(a.effectiveDate) || b.recordedAt.localeCompare(a.recordedAt) || b.id.localeCompare(a.id));
