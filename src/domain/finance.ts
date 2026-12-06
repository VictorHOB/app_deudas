// Reglas independientes de React y de SQLite. Importes en centavos USD.
import { formatMoney } from './format';
import { FieldLimits } from './limits';

export type Direction = 'receivable' | 'payable';
export type Origin = 'previous' | 'money' | 'credit';
export type Person = { id: string; name: string; detail: string };
export type Debt = {
  id: string; personId?: string; title: string; direction: Direction;
  mandatory: boolean; dueDate?: string; createdAt: string;
};
/** Corrección conservada: motivo corto (title) y explicación (detail). */
export type Revision = { before: number; after: number; title: string; detail: string; recordedAt: string };
export type Void = { at: string; reason: string };
export type OperationKind = 'initial' | 'income' | 'expense' | 'opening' | 'increase' | 'settle' | 'forgive';
export type Operation = {
  id: string; commandId: string; debtId?: string; personId?: string;
  kind: OperationKind;
  title: string; detail: string; amount: number; cash: number;
  effectiveDate: string; recordedAt: string; origin?: Origin;
  revisions?: Revision[]; voided?: Void;
  /** Fuente de financiamiento donde entró o salió el dinero. Sin valor = la principal (registros anteriores a las fuentes). */
  sourceId?: string;
  /** 'adjust' = «Actualizar saldo»: un ingreso o gasto por la diferencia que no cuenta como entrada ni salida. */
  purpose?: 'adjust';
};
/** Fuente de financiamiento (banco, cartera, caja chica). Siempre existe la principal: se puede renombrar, no eliminar. */
export type Source = { id: string; name: string; main: boolean; createdAt: string };
export type FinanceState = { people: Person[]; debts: Debt[]; operations: Operation[]; applied: string[]; sources: Source[] };
type Stamp = { id: string; effectiveDate: string; recordedAt: string };
/** sourceId: de qué fuente sale o a cuál entra el dinero (sin valor = la principal). */
type FromSource = { sourceId?: string };
export type FinanceAction =
  | { type: 'person'; id: string; name: string; detail: string }
  /** Corrige el nombre o el detalle de una persona existente (su ID e historial no cambian). */
  | { type: 'editPerson'; id: string; personId: string; name: string; detail: string }
  /** withCash=false en un ingreso o gasto: histórico, queda anotado sin cambiar el saldo. */
  | (Stamp & FromSource & { type: 'record'; kind: 'initial' | 'income' | 'expense' | Direction; personId?: string; newPerson?: { name: string; detail: string }; title: string; detail: string; amount: number; origin: Origin; mandatory: boolean; dueDate?: string; closure?: 'historical' | 'cash'; closedOn?: string; withCash?: boolean })
  /** withCash=false en un cobro/pago: se saldó sin dinero (en especie, intercambio o histórico). */
  | (Stamp & FromSource & { type: 'operate'; debtId: string; kind: 'settle' | 'increase' | 'forgive' | 'correct'; title: string; detail: string; amount: number; origin: Origin; reopen: boolean; withCash?: boolean })
  | { type: 'mandatory'; id: string; debtId: string; value: boolean }
  | { type: 'void'; id: string; operationId: string; reason: string; recordedAt: string }
  /** Un cobro o pago real repartido entre varias deudas de la misma persona y sentido. */
  | (Stamp & FromSource & { type: 'payment'; personId: string; direction: Direction; title: string; detail: string; allocations: Allocation[]; withCash?: boolean })
  /** Nueva fuente, cambio de nombre, o eliminación (solo si no es la principal y no tiene movimientos). */
  | { type: 'source'; id: string; name: string; createdAt: string }
  | { type: 'editSource'; id: string; sourceId: string; name: string }
  | { type: 'deleteSource'; id: string; sourceId: string }
  /** Actualizar saldo: se escribe el saldo real y se registra la diferencia como ingreso o gasto de esa fuente. */
  | (Stamp & { type: 'balance'; sourceId: string; balance: number; detail: string })
  /** Pasa dinero de una fuente a otra: Mi dinero no cambia. */
  | (Stamp & { type: 'transfer'; fromSourceId: string; toSourceId: string; amount: number; title: string; detail: string })
  /** Cruza lo que una persona te debe con lo que le debes, sin mover dinero. Ambos lados deben sumar lo mismo. */
  | (Stamp & { type: 'offset'; personId: string; receivable: Allocation[]; payable: Allocation[]; title: string; detail: string })
  /** Edita un movimiento de Mi dinero (saldo inicial, ingreso o gasto). Queda constancia en el historial. */
  | { type: 'editMoney'; id: string; operationId: string; title: string; detail: string; amount: number; effectiveDate: string; reason: string; recordedAt: string }
  /**
   * Gasto compartido: un total repartido entre varias personas y, opcionalmente, yo.
   * payer 'me': lo pagué yo ahora (sale de Mi dinero); si no, el ID de quien lo pagó (le debo el total menos su propia parte).
   */
  /** withCash=false con payer 'me': histórico o con dinero ya descontado; nada cambia Mi dinero. */
  | (Stamp & FromSource & { type: 'shared'; title: string; detail: string; payer: 'me' | string; myShare: number; shares: { personId: string; amount: number }[]; withCash?: boolean })
  /** Edita la deuda sobre su registro inicial: importe, fecha, título, detalle y vencimiento. Queda constancia en el historial. */
  | { type: 'editDebt'; id: string; debtId: string; title: string; detail: string; amount: number; effectiveDate: string; dueDate?: string; reason: string; recordedAt: string }
  /** Elimina definitivamente movimientos ya anulados (no afectan ningún saldo). */
  | { type: 'purge'; id: string; operationIds: string[] };
export type Allocation = { debtId: string; amount: number };

/** La fuente principal: existe siempre (la crea la migración 3), se puede renombrar y no se elimina. */
/**
 * Préstamo ya devuelto al registrarlo: salida de dinero al crear la deuda y su pago en el mismo registro (neto 0).
 * Como una transferencia, no cuenta como entrada ni salida de Mi dinero.
 */
export function creationPair(state: FinanceState, op: Operation): Operation[] {
  if (!op.debtId || (op.kind !== 'opening' && op.kind !== 'settle')) return [];
  const parts = state.operations.filter(item => item.commandId === op.commandId && item.debtId === op.debtId && (item.kind === 'opening' || item.kind === 'settle'));
  const opening = parts.find(item => item.kind === 'opening');
  const close = parts.find(item => item.kind === 'settle');
  return parts.length === 2 && opening?.origin === 'money' && !!close && opening.cash !== 0 && opening.cash + close.cash === 0 ? parts : [];
}

/** «Actualizar saldo» (y el «Saldo inicial» de versiones anteriores): ajustes que no son entradas ni salidas. */
export const isAdjustment = (op: Operation) => op.purpose === 'adjust' || op.kind === 'initial';

export const MAIN_SOURCE_ID = 'source-main';
export const mainSource = (): Source => ({ id: MAIN_SOURCE_ID, name: 'Principal', main: true, createdAt: '2026-11-29T00:00:00.000Z' });
export const emptyState = (): FinanceState => ({ people: [], debts: [], operations: [], applied: [], sources: [mainSource()] });

/** Fuente de un movimiento. Los que mueven dinero o son de Mi dinero sin fuente guardada pertenecen a la principal. */
export function sourceOf(op: Operation): string | undefined {
  return op.sourceId ?? (op.cash !== 0 || !op.debtId ? MAIN_SOURCE_ID : undefined);
}
export function sourceBalance(state: FinanceState, sourceId: string) {
  return state.operations.filter(op => isValid(op) && sourceOf(op) === sourceId).reduce((sum, op) => sum + op.cash, 0);
}
/** Clave para comparar nombres: sin tildes, sin mayúsculas, sin espacios de más. */
export const nameKey = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
/** ¿Ya hay otra fuente con ese nombre? Ignora mayúsculas, tildes y espacios de más. */
export function sourceNameTaken(state: FinanceState, name: string, exceptId?: string) {
  return state.sources.some(source => source.id !== exceptId && nameKey(source.name) === nameKey(name));
}
/** Las dos partes de una transferencia (salida de una fuente y entrada en otra, mismo comando). Vacío si no lo es. */
export function transferParts(state: FinanceState, op: Operation) {
  if (op.debtId || (op.kind !== 'income' && op.kind !== 'expense')) return [];
  const parts = state.operations.filter(item => item.commandId === op.commandId && !item.debtId && (item.kind === 'income' || item.kind === 'expense'));
  return parts.length === 2 ? parts : [];
}

/** ID único para cada comando. Se guarda en SQLite: no depende de un contador en memoria. */
export function newId(): string {
  const native = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID;
  if (native) return native.call((globalThis as { crypto?: object }).crypto);
  const hex = (length: number) => Array.from({ length }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${Date.now().toString(16).padStart(12, '0').slice(-12)}`;
}

export const isValid = (op: Operation) => !op.voided;
const validFor = (state: FinanceState, debtId: string) => state.operations.filter(op => op.debtId === debtId && isValid(op));

/** Un pendiente queda anulado cuando su apertura fue anulada. */
export function debtVoided(state: FinanceState, id: string) {
  const opening = state.operations.find(op => op.debtId === id && op.kind === 'opening');
  return !!opening?.voided;
}

export function debtTotals(state: FinanceState, id: string) {
  const operations = validFor(state, id);
  const sum = (kinds: OperationKind[]) => operations.filter(op => kinds.includes(op.kind)).reduce((total, op) => total + op.amount, 0);
  const total = sum(['opening', 'increase']);
  const settled = sum(['settle']);
  const forgiven = sum(['forgive']);
  return { total, settled, forgiven, closed: settled + forgiven, pending: total - settled - forgiven };
}
export function personTotals(state: FinanceState, personId?: string) {
  return state.debts.filter(debt => personId === undefined || debt.personId === personId).reduce((sum, debt) => {
    const pending = debtTotals(state, debt.id).pending;
    sum[debt.direction] += pending;
    if (debt.direction === 'payable' && debt.mandatory) sum.mandatory += pending;
    return sum;
  }, { receivable: 0, payable: 0, mandatory: 0 });
}
export function financeTotals(state: FinanceState) {
  const current = state.operations.filter(isValid).reduce((sum, op) => sum + op.cash, 0);
  const pending = personTotals(state);
  const otherPayments = pending.payable - pending.mandatory;
  return { current, ...pending, afterMandatory: current - pending.mandatory,
    ifCollected: current + pending.receivable, ifPaid: current - pending.payable,
    debtsSettled: current + pending.receivable - otherPayments,
    ifBoth: current + pending.receivable - pending.payable };
}
export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
/** Texto → centavos. Acepta coma o punto y hasta 2 decimales («25», «25,5», «25,»). allowZero: para un saldo. */
export function parseMoney(value: string, allowZero = false) {
  const text = value.trim();
  if (!/^\d+(?:[.,]\d{0,2})?$/.test(text)) throw new Error('Escribe un importe con hasta dos decimales, sin separadores de miles.');
  const [whole, fraction = ''] = text.replace(',', '.').split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount > FieldLimits.maxAmountCents) throw new Error(`El importe máximo es ${formatMoney(FieldLimits.maxAmountCents)}.`);
  if (amount < 0 || (amount === 0 && !allowZero)) throw new Error('El importe debe ser mayor que cero.');
  return amount;
}
function cashFor(direction: Direction, origin: Origin, amount: number) {
  return origin === 'money' ? (direction === 'receivable' ? -amount : amount) : 0;
}
function ensure(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

/** Movimientos que una anulación afecta: todo el grupo del mismo comando (p. ej. apertura + cierre). */
export function voidGroup(state: FinanceState, operationId: string) {
  const target = state.operations.find(op => op.id === operationId);
  if (!target) return [];
  return state.operations.filter(op => op.commandId === target.commandId && isValid(op));
}

/** Deudas abiertas de una persona en un sentido, de la más antigua a la más reciente. */
export function openDebtsFor(state: FinanceState, personId: string, direction: Direction) {
  const opening = (debtId: string) => state.operations.find(op => op.debtId === debtId && op.kind === 'opening');
  return state.debts
    .filter(debt => debt.personId === personId && debt.direction === direction && !debtVoided(state, debt.id) && debtTotals(state, debt.id).pending > 0)
    .sort((a, b) => (opening(a.id)?.effectiveDate ?? '').localeCompare(opening(b.id)?.effectiveDate ?? '') || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

const words = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9ñ]+/).filter(word => word.length >= 3);

/**
 * Reparto sugerido. Primero las deudas cuyo título aparece en `hint` (título y detalle del pago:
 * «Cobro behemot» → «Mtg behemot»); después, de la más antigua a la más reciente.
 * leftover > 0 si el importe supera lo adeudado.
 */
export function suggestAllocation(state: FinanceState, personId: string, direction: Direction, total: number, hint = '') {
  let remaining = Math.max(0, total);
  const allocations: Allocation[] = [];
  const said = new Set(words(hint));
  const score = (debt: Debt) => words(debt.title).filter(word => said.has(word)).length;
  const debts = openDebtsFor(state, personId, direction).map((debt, index) => ({ debt, index, score: score(debt) }))
    .sort((a, b) => b.score - a.score || a.index - b.index).map(item => item.debt);
  for (const debt of debts) {
    const amount = Math.min(remaining, debtTotals(state, debt.id).pending);
    allocations.push({ debtId: debt.id, amount });
    remaining -= amount;
  }
  return { allocations, leftover: remaining };
}

/** Reparte un importe entre deudas en el orden dado: cada una se salda completa hasta que no alcanza; la última recibe lo que sobra. */
export function allocateInOrder(state: FinanceState, debtIds: string[], total: number) {
  let remaining = Math.max(0, total);
  const allocations: Allocation[] = [];
  for (const debtId of debtIds) {
    const amount = Math.min(remaining, debtTotals(state, debtId).pending);
    allocations.push({ debtId, amount });
    remaining -= amount;
  }
  return { allocations, leftover: remaining };
}

/** Compensación: cuánto se puede cruzar y cómo se reparte en cada lado (primero lo más antiguo). */
export function offsetPlan(state: FinanceState, personId: string, amount: number) {
  const side = (direction: Direction) => {
    let remaining = Math.max(0, amount);
    const allocations: Allocation[] = [];
    let owed = 0;
    for (const debt of openDebtsFor(state, personId, direction)) {
      const pending = debtTotals(state, debt.id).pending;
      owed += pending;
      const part = Math.min(remaining, pending);
      if (part > 0) allocations.push({ debtId: debt.id, amount: part });
      remaining -= part;
    }
    return { allocations, owed };
  };
  const receivable = side('receivable');
  const payable = side('payable');
  return { receivable: receivable.allocations, payable: payable.allocations, max: Math.min(receivable.owed, payable.owed) };
}

/** Partes de un gasto compartido (aperturas y mi gasto del mismo comando). Vacío si el comando no es un gasto compartido. */
export function sharedParts(state: FinanceState, commandId: string) {
  const parts = state.operations.filter(op => op.commandId === commandId && (op.kind === 'opening' || op.kind === 'expense'));
  const openings = parts.filter(op => op.kind === 'opening').length;
  return openings >= 2 || (openings >= 1 && parts.length > openings) ? parts : [];
}

/** Movimientos que una eliminación definitiva abarcaría: el grupo completo y, si incluye una apertura, toda su deuda. */
export function purgeScope(state: FinanceState, operationIds: string[]) {
  const ids = new Set<string>();
  const commands = new Set(state.operations.filter(op => operationIds.includes(op.id)).map(op => op.commandId));
  state.operations.filter(op => commands.has(op.commandId)).forEach(op => ids.add(op.id));
  const openedDebts = new Set(state.operations.filter(op => ids.has(op.id) && op.kind === 'opening' && op.debtId).map(op => op.debtId as string));
  state.operations.filter(op => op.debtId && openedDebts.has(op.debtId)).forEach(op => ids.add(op.id));
  return { operationIds: [...ids], debtIds: [...openedDebts] };
}

/** Acción completa y pura: si falla, no modifica el estado. El mismo intento no se aplica dos veces. */
export function applyFinanceAction(state: FinanceState, action: FinanceAction): FinanceState {
  if (state.applied.includes(action.id)) return state;
  const next = applyAction(state, action);
  // Cada movimiento nuevo de dinero (o de Mi dinero, aunque sea histórico) queda en la fuente elegida.
  const source = 'sourceId' in action && action.sourceId ? action.sourceId : MAIN_SOURCE_ID;
  const known = new Set(state.operations.map(op => op.id));
  if (!next.operations.some(op => !known.has(op.id) && !op.sourceId && (op.cash !== 0 || !op.debtId))) return next;
  return { ...next, operations: next.operations.map(op => known.has(op.id) || op.sourceId || (op.cash === 0 && op.debtId) ? op : { ...op, sourceId: source }) };
}

function applyAction(state: FinanceState, action: FinanceAction): FinanceState {
  const next: FinanceState = { ...state, people: [...state.people], debts: [...state.debts], operations: [...state.operations], applied: [...state.applied, action.id], sources: [...state.sources] };
  // Fuente del dinero de esta acción (la principal si no se elige otra).
  const source = 'sourceId' in action && action.sourceId ? action.sourceId : MAIN_SOURCE_ID;
  if ('sourceId' in action && action.type !== 'editSource' && action.type !== 'deleteSource')
    ensure(state.sources.some(item => item.id === source), 'Elige una fuente existente.');
  if (action.type === 'source' || action.type === 'editSource') {
    const name = action.name.trim();
    ensure(name, 'Escribe el nombre de la fuente.');
    const sourceId = action.type === 'source' ? `source-${action.id}` : action.sourceId;
    ensure(action.type === 'source' || state.sources.some(item => item.id === sourceId), 'No se encuentra la fuente.');
    ensure(!sourceNameTaken(state, name, sourceId), `Ya hay una fuente llamada «${name}». Usa otro nombre para no confundirlas.`);
    if (action.type === 'source') {
      ensure(Number.isFinite(Date.parse(action.createdAt)), 'No se pudo determinar la fecha de registro.');
      next.sources.push({ id: sourceId, name, main: false, createdAt: action.createdAt });
    } else next.sources = state.sources.map(item => item.id === sourceId ? { ...item, name } : item);
    return next;
  }
  if (action.type === 'deleteSource') {
    const target = state.sources.find(item => item.id === action.sourceId);
    ensure(target, 'No se encuentra la fuente.');
    ensure(!target.main, 'La fuente principal no se puede eliminar. Puedes cambiarle el nombre.');
    ensure(!state.operations.some(op => sourceOf(op) === target.id), 'Esta fuente tiene movimientos (aunque estén anulados). Solo se elimina una fuente vacía.');
    next.sources = state.sources.filter(item => item.id !== target.id);
    return next;
  }
  if (action.type === 'balance') {
    ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    ensure(Number.isSafeInteger(action.balance) && action.balance >= 0, 'Escribe el saldo real: cero o más.');
    const diff = action.balance - sourceBalance(state, source);
    ensure(diff !== 0, 'El saldo ya es ese: no hay nada que actualizar.');
    next.operations.push({ id: `op-${action.id}`, commandId: action.id, kind: diff > 0 ? 'income' : 'expense', sourceId: source, purpose: 'adjust',
      title: `Actualización de saldo a ${formatMoney(action.balance)}`, detail: action.detail.trim(), amount: Math.abs(diff), cash: diff,
      effectiveDate: action.effectiveDate, recordedAt: action.recordedAt });
    ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
    return next;
  }
  if (action.type === 'transfer') {
    ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    ensure(action.title.trim(), 'Escribe un título o motivo.');
    ensure(Number.isSafeInteger(action.amount) && action.amount > 0, 'El importe debe ser positivo.');
    ensure(state.sources.some(item => item.id === action.fromSourceId) && state.sources.some(item => item.id === action.toSourceId), 'Elige las dos fuentes.');
    ensure(action.fromSourceId !== action.toSourceId, 'Elige dos fuentes distintas.');
    const base = { commandId: action.id, title: action.title.trim(), detail: action.detail.trim(), amount: action.amount, effectiveDate: action.effectiveDate, recordedAt: action.recordedAt };
    next.operations.push({ ...base, id: `op-${action.id}-out`, kind: 'expense', sourceId: action.fromSourceId, cash: -action.amount },
      { ...base, id: `op-${action.id}-in`, kind: 'income', sourceId: action.toSourceId, cash: action.amount });
    return next;
  }
  if (action.type === 'person') {
    ensure(action.name.trim(), 'Escribe el nombre de la persona o empresa.');
    next.people.push({ id: `person-${action.id}`, name: action.name.trim(), detail: action.detail.trim() });
    return next;
  }
  if (action.type === 'editPerson') {
    ensure(state.people.some(person => person.id === action.personId), 'No se encuentra la persona.');
    ensure(action.name.trim(), 'Escribe el nombre de la persona o empresa.');
    next.people = state.people.map(person => person.id === action.personId ? { ...person, name: action.name.trim(), detail: action.detail.trim() } : person);
    return next;
  }
  if (action.type === 'mandatory') {
    const debt = state.debts.find(item => item.id === action.debtId);
    ensure(debt, 'No se encuentra el pendiente.');
    ensure(debt.direction === 'payable', 'Solo un pendiente por pagar puede marcarse como obligatorio.');
    ensure(!debtVoided(state, debt.id), 'Este pendiente está anulado.');
    next.debts = state.debts.map(item => item.id === action.debtId ? { ...item, mandatory: action.value } : item);
    return next;
  }
  if (action.type === 'void') {
    const target = state.operations.find(op => op.id === action.operationId);
    ensure(target, 'No se encuentra el movimiento.');
    ensure(isValid(target), 'Este movimiento ya está anulado.');
    ensure(action.reason.trim(), 'Explica por qué se anula el movimiento.');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    const group = voidGroup(state, target.id);
    const ids = new Set(group.map(op => op.id));
    for (const opening of group.filter(op => op.kind === 'opening' && op.debtId)) {
      const later = validFor(state, opening.debtId as string).filter(op => !ids.has(op.id));
      const debtTitle = state.debts.find(item => item.id === opening.debtId)?.title ?? opening.title;
      ensure(later.length === 0, `«${debtTitle}» tiene ${later.length} ${later.length === 1 ? 'movimiento posterior' : 'movimientos posteriores'}. Anúlalos primero y después su inicio.`);
    }
    const voided: Void = { at: action.recordedAt, reason: action.reason.trim() };
    next.operations = state.operations.map(op => ids.has(op.id) ? { ...op, voided } : op);
    for (const debtId of new Set(group.map(op => op.debtId).filter((value): value is string => !!value)))
      ensure(debtTotals(next, debtId).pending >= 0,
        'No se puede anular: lo ya pagado, cobrado o condonado superaría lo reconocido. Anula primero esos movimientos.');
    return next;
  }
  if (action.type === 'purge') {
    ensure(action.operationIds.length > 0, 'No hay movimientos para eliminar.');
    ensure(action.operationIds.every(id => state.operations.some(op => op.id === id)), 'No se encuentra el movimiento.');
    const scope = purgeScope(state, action.operationIds);
    ensure(scope.operationIds.every(id => !isValid(state.operations.find(op => op.id === id)!)),
      'Solo se pueden eliminar movimientos anulados. Anúlalos primero.');
    const removed = new Set(scope.operationIds);
    next.operations = state.operations.filter(op => !removed.has(op.id));
    next.debts = state.debts.filter(debt => !scope.debtIds.includes(debt.id));
    return next;
  }
  if (action.type === 'editDebt') return applyEditDebt(state, next, action);
  if (action.type === 'editMoney') return applyEditMoney(state, next, action);
  if (action.type === 'offset') {
    ensure(state.people.some(person => person.id === action.personId), 'Selecciona una persona existente.');
    ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    ensure(action.title.trim(), 'Escribe un título o motivo.');
    const sides = [['receivable', 'r', action.receivable], ['payable', 'p', action.payable]] as const;
    const sums = sides.map(([direction, key, allocations]) => {
      const used = allocations.filter(item => item.amount !== 0);
      ensure(used.length > 0, 'Elige al menos una deuda de cada lado.');
      ensure(new Set(used.map(item => item.debtId)).size === used.length, 'Cada deuda puede aparecer una sola vez.');
      used.forEach((item, index) => {
        const debt = state.debts.find(entry => entry.id === item.debtId);
        ensure(debt, 'No se encuentra una de las deudas.');
        ensure(debt.personId === action.personId && debt.direction === direction, 'Las deudas deben ser de esta persona y del lado correcto.');
        ensure(!debtVoided(state, debt.id), `La deuda «${debt.title}» está anulada.`);
        ensure(Number.isSafeInteger(item.amount) && item.amount > 0, 'Cada parte debe ser un importe positivo.');
        ensure(item.amount <= debtTotals(state, debt.id).pending, `«${debt.title}»: el importe supera lo que falta.`);
        next.operations.push({ id: `op-${action.id}-${key}${index + 1}`, commandId: action.id, debtId: item.debtId, kind: 'settle',
          title: action.title.trim(), detail: action.detail.trim(), amount: item.amount, cash: 0,
          effectiveDate: action.effectiveDate, recordedAt: action.recordedAt });
      });
      return used.reduce((sum, item) => sum + item.amount, 0);
    });
    ensure(sums[0] === sums[1], 'Lo que se compensa de cada lado debe sumar lo mismo.');
    return next;
  }
  if (action.type === 'shared') {
    ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    ensure(action.title.trim(), 'Escribe un título o motivo.');
    ensure(Number.isSafeInteger(action.myShare) && action.myShare >= 0, 'Mi parte no puede ser negativa.');
    ensure(action.payer === 'me' || action.withCash !== false, 'Si pagó otra persona, Mi dinero ya no cambia: no hace falta marcarlo sin dinero.');
    const shares = action.shares.filter(item => item.amount !== 0);
    ensure(shares.length > 0, 'Añade al menos una persona con su parte.');
    ensure(new Set(shares.map(item => item.personId)).size === shares.length, 'Cada persona puede aparecer una sola vez en el reparto.');
    shares.forEach(item => {
      ensure(state.people.some(person => person.id === item.personId), 'Una de las personas del reparto no existe.');
      ensure(Number.isSafeInteger(item.amount) && item.amount > 0, 'Cada parte debe ser un importe positivo.');
    });
    const total = action.myShare + shares.reduce((sum, item) => sum + item.amount, 0);
    ensure(Number.isSafeInteger(total) && total > 0, 'El total debe ser mayor que cero.');
    const base = { commandId: action.id, title: action.title.trim(), detail: action.detail.trim(), effectiveDate: action.effectiveDate, recordedAt: action.recordedAt };
    const open = (key: string, personId: string, direction: Direction, amount: number, origin: Origin) => {
      const debtId = `debt-${action.id}-${key}`;
      next.debts.push({ id: debtId, personId, title: base.title, direction, mandatory: false, createdAt: action.recordedAt });
      next.operations.push({ ...base, id: `op-${action.id}-${key}`, debtId, kind: 'opening', origin, amount, cash: cashFor(direction, origin, amount) });
    };
    if (action.payer === 'me') {
      // Sin dinero: mi parte queda como gasto histórico y lo que me deben, como deuda que ya existía.
      const withCash = action.withCash !== false;
      if (action.myShare > 0) next.operations.push({ ...base, id: `op-${action.id}-me`, kind: 'expense', amount: action.myShare, cash: withCash ? -action.myShare : 0 });
      shares.forEach((item, index) => open(String(index + 1), item.personId, 'receivable', item.amount, withCash ? 'money' : 'previous'));
    } else {
      ensure(state.people.some(person => person.id === action.payer), 'Elige quién pagó.');
      const payerShare = shares.find(item => item.personId === action.payer)?.amount ?? 0;
      ensure(total - payerShare > 0, 'Si quien pagó solo cubrió su propia parte, no hay nada que registrar.');
      open('0', action.payer, 'payable', total - payerShare, 'credit');
      shares.forEach((item, index) => { if (item.personId !== action.payer) open(String(index + 1), item.personId, 'receivable', item.amount, 'credit'); });
    }
    ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
    return next;
  }
  if (action.type === 'payment') {
    ensure(state.people.some(person => person.id === action.personId), 'Selecciona una persona existente.');
    ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
    ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
    ensure(action.title.trim(), 'Escribe un título o motivo.');
    const used = action.allocations.filter(item => item.amount !== 0);
    ensure(used.length > 0, 'Reparte el importe en al menos una deuda.');
    ensure(new Set(used.map(item => item.debtId)).size === used.length, 'Cada deuda puede aparecer una sola vez en el reparto.');
    used.forEach((item, index) => {
      const debt = state.debts.find(entry => entry.id === item.debtId);
      ensure(debt, 'No se encuentra una de las deudas.');
      ensure(debt.personId === action.personId && debt.direction === action.direction, 'Todas las deudas deben ser de la misma persona y del mismo sentido.');
      ensure(!debtVoided(state, debt.id), `La deuda «${debt.title}» está anulada.`);
      ensure(Number.isSafeInteger(item.amount) && item.amount > 0, 'Cada parte del reparto debe ser un importe positivo.');
      const pending = debtTotals(state, debt.id).pending;
      ensure(item.amount <= pending, `«${debt.title}»: el importe supera lo que falta (${pending / 100}).`);
      next.operations.push({ id: `op-${action.id}-${index + 1}`, commandId: action.id, debtId: debt.id, kind: 'settle',
        title: action.title.trim(), detail: action.detail.trim(), amount: item.amount,
        cash: action.withCash === false ? 0 : action.direction === 'receivable' ? item.amount : -item.amount,
        effectiveDate: action.effectiveDate, recordedAt: action.recordedAt });
    });
    ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
    return next;
  }
  ensure(Number.isSafeInteger(action.amount) && action.amount > 0, 'El importe debe ser positivo, en centavos.');
  ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (DD/MM/AAAA).');
  ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
  ensure(action.title.trim(), 'Escribe un título o motivo.');
  const base = { id: `op-${action.id}`, commandId: action.id, title: action.title.trim(), detail: action.detail.trim(), amount: action.amount,
    effectiveDate: action.effectiveDate, recordedAt: action.recordedAt };
  if (action.type === 'record') {
    ensure(!action.personId || state.people.some(person => person.id === action.personId), 'Selecciona una persona existente.');
    ensure(!action.personId || !action.newPerson, 'Elige persona existente o nueva.');
    let personId = action.personId;
    if (action.newPerson) {
      ensure(action.newPerson.name.trim(), 'Escribe el nombre de la nueva persona.');
      personId = `person-${action.id}`;
      next.people.push({ id: personId, name: action.newPerson.name.trim(), detail: action.newPerson.detail.trim() });
    }
    if (action.kind === 'initial' || action.kind === 'income' || action.kind === 'expense') {
      ensure(!action.closure, 'Los movimientos directos de YO ya están realizados.');
      ensure(action.kind === 'initial' || (!personId && !action.newPerson), 'Una entrada o salida no lleva persona: registra una deuda, un cobro o un pago.');
      const cash = action.withCash === false ? 0 : action.kind === 'expense' ? -action.amount : action.amount;
      next.operations.push({ ...base, personId, kind: action.kind, cash });
    } else {
      ensure(!action.closure || action.closure === 'historical' || action.closure === 'cash', 'El cierre no es válido.');
      // Dinero al crearla (origin) × ya pagada (closure 'cash', siempre con dinero). 'historical' (sin dinero) queda para datos anteriores.
      ensure(!(action.closure === 'historical' && action.origin === 'money'), 'Si salió dinero al prestar y ya me lo devolvieron, ese pago también entra a Mi dinero.');
      ensure(!action.closure || (!action.mandatory && !action.dueDate), 'Una deuda ya pagada no lleva pago obligatorio ni vencimiento.');
      ensure(!action.closedOn || (!!action.closure && validDate(action.closedOn) && action.closedOn >= action.effectiveDate),
        'La fecha del pago debe ser válida (DD/MM/AAAA) y no anterior a la de la deuda.');
      ensure(!action.dueDate || validDate(action.dueDate), 'La fecha límite debe ser válida (DD/MM/AAAA).');
      const debtId = `debt-${action.id}`;
      next.debts.push({ id: debtId, personId, title: base.title, direction: action.kind,
        mandatory: action.kind === 'payable' && action.mandatory, dueDate: action.dueDate || undefined, createdAt: action.recordedAt });
      next.operations.push({ ...base, debtId, kind: 'opening', origin: action.origin, cash: cashFor(action.kind, action.origin, action.amount) });
      if (action.closure) {
        const received = action.kind === 'receivable';
        const historical = action.closure === 'historical';
        const returned = action.origin === 'money';
        next.operations.push({ ...base, id: `${base.id}-close`, debtId, kind: 'settle', effectiveDate: action.closedOn || base.effectiveDate,
          title: historical ? received ? 'Cobro histórico' : 'Pago histórico' : returned ? received ? 'Me lo devolvió' : 'Lo devolví' : received ? 'Cobro recibido' : 'Pago realizado',
          detail: historical ? 'Ya estaba saldado al registrarlo. Sin efecto en Mi dinero.' : returned ? 'Préstamo ya devuelto al registrarlo: salió y volvió.' : 'Saldado al registrar la deuda.',
          cash: historical ? 0 : received ? action.amount : -action.amount });
      }
    }
  } else {
    const debt = state.debts.find(item => item.id === action.debtId);
    ensure(debt, 'No se encuentra el pendiente.');
    ensure(!debtVoided(state, debt.id), 'Este pendiente está anulado: no admite nuevos movimientos.');
    const totals = debtTotals(state, debt.id);
    if (action.kind === 'correct') {
      const opening = state.operations.find(op => op.debtId === debt.id && op.kind === 'opening');
      ensure(opening, 'No se encuentra la apertura.');
      ensure(!state.operations.some(op => op.commandId === opening.commandId && op.debtId === debt.id && op.kind === 'settle' && isValid(op)),
        'Esta deuda se registró ya pagada: cambia el importe con «Editar deuda», que ajusta también su pago.');
      ensure(action.detail.trim(), 'Explica el motivo de la corrección en Detalle.');
      ensure(action.amount !== opening.amount, 'El importe correcto es igual al actual: no hay nada que corregir.');
      ensure(totals.total - opening.amount + action.amount >= totals.closed,
        'No puedes corregir ese importe: quedaría por debajo de lo ya pagado, cobrado o condonado.');
      next.operations = state.operations.map(op => op.id !== opening.id ? op : { ...op, amount: action.amount,
        cash: cashFor(debt.direction, op.origin ?? 'previous', action.amount),
        revisions: [...(op.revisions ?? []), { before: op.amount, after: action.amount, title: action.title.trim(), detail: action.detail.trim(), recordedAt: action.recordedAt }] });
    } else {
      if (action.kind === 'increase') ensure(totals.pending > 0 || action.reopen, 'Reabre el pendiente desde su ficha para añadir un importe tras saldarlo.');
      else {
        ensure(totals.pending > 0, 'Este pendiente ya está saldado.');
        ensure(action.amount <= totals.pending, 'El importe supera el pendiente. Registra como máximo el restante.');
      }
      if (action.kind === 'increase' || action.kind === 'forgive') ensure(action.detail.trim(), 'Explica el motivo en Detalle.');
      const cash = action.kind === 'settle' ? (action.withCash === false ? 0 : debt.direction === 'receivable' ? action.amount : -action.amount)
        : action.kind === 'increase' ? cashFor(debt.direction, action.origin, action.amount) : 0;
      next.operations.push({ ...base, debtId: debt.id, kind: action.kind, cash, origin: action.kind === 'increase' ? action.origin : undefined });
    }
  }
  ensure(next.operations.every(op => Number.isSafeInteger(op.amount) && Number.isSafeInteger(op.cash)), 'El importe supera el límite permitido.');
  ensure(next.debts.every(debt => { const total = debtTotals(next, debt.id); return Number.isSafeInteger(total.total) && total.pending >= 0; }), 'La operación produciría un saldo no válido.');
  ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
  return next;
}

function applyEditDebt(state: FinanceState, next: FinanceState, action: Extract<FinanceAction, { type: 'editDebt' }>): FinanceState {
  const debt = state.debts.find(item => item.id === action.debtId);
  ensure(debt, 'No se encuentra la deuda.');
  ensure(!debtVoided(state, debt.id), 'Esta deuda está anulada.');
  const opening = state.operations.find(op => op.debtId === debt.id && op.kind === 'opening');
  ensure(opening, 'No se encuentra el registro inicial de la deuda.');
  ensure(action.title.trim(), 'Escribe el título de la deuda.');
  ensure(Number.isSafeInteger(action.amount) && action.amount > 0, 'El importe debe ser positivo.');
  ensure(validDate(action.effectiveDate), 'La fecha debe ser válida (DD/MM/AAAA).');
  ensure(!action.dueDate || validDate(action.dueDate), 'La fecha límite debe ser válida (DD/MM/AAAA).');
  ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
  const title = action.title.trim();
  const detail = action.detail.trim();
  const dueDate = action.dueDate || undefined;
  const changes = [
    title !== debt.title && `Título: «${debt.title}» → «${title}»`,
    action.effectiveDate !== opening.effectiveDate && `Fecha: ${opening.effectiveDate} → ${action.effectiveDate}`,
    detail !== opening.detail && 'Detalle actualizado',
    dueDate !== debt.dueDate && `Vence: ${debt.dueDate ?? 'sin fecha'} → ${dueDate ?? 'sin fecha'}`,
  ].filter((item): item is string => !!item);
  ensure(changes.length > 0 || action.amount !== opening.amount, 'No hay cambios que guardar.');
  // Un histórico saldado (apertura + cierre en el mismo registro) se mantiene saldado al cambiar su importe o fecha.
  const twin = state.operations.find(op => op.commandId === opening.commandId && op.debtId === debt.id && op.kind === 'settle' && isValid(op) && op.amount === opening.amount);
  next.operations = state.operations.map(op => {
    if (op.id === opening.id) return { ...op, title, detail, amount: action.amount, effectiveDate: action.effectiveDate,
      cash: cashFor(debt.direction, op.origin ?? 'previous', action.amount),
      revisions: [...(op.revisions ?? []), { before: op.amount, after: action.amount, title: 'Edición',
        detail: [...changes, action.reason.trim()].filter(Boolean).join('. '), recordedAt: action.recordedAt }] };
    // El pago del mismo registro sigue a la fecha de la deuda solo si tenía la misma.
    if (twin && op.id === twin.id) return { ...op, amount: action.amount, effectiveDate: twin.effectiveDate === opening.effectiveDate ? action.effectiveDate : op.effectiveDate,
      cash: op.cash === 0 ? 0 : Math.sign(op.cash) * action.amount };
    return op;
  });
  next.debts = state.debts.map(item => item.id === debt.id ? { ...item, title, dueDate } : item);
  ensure(!twin || twin.effectiveDate === opening.effectiveDate || twin.effectiveDate >= action.effectiveDate, 'La deuda no puede empezar después de su pago.');
  ensure(debtTotals(next, debt.id).pending >= 0, 'No puedes poner un importe menor que lo ya pagado, cobrado o perdonado.');
  ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
  return next;
}

const moneyKinds: OperationKind[] = ['initial', 'income', 'expense'];
function applyEditMoney(state: FinanceState, next: FinanceState, action: Extract<FinanceAction, { type: 'editMoney' }>): FinanceState {
  const op = state.operations.find(item => item.id === action.operationId);
  ensure(op, 'No se encuentra el movimiento.');
  ensure(moneyKinds.includes(op.kind), 'Solo se editan aquí el saldo inicial, los ingresos y los gastos.');
  ensure(isValid(op), 'Este movimiento está anulado.');
  ensure(transferParts(state, op).length === 0, 'Una transferencia no se edita: anúlala y regístrala de nuevo.');
  ensure(op.purpose !== 'adjust', 'Una actualización de saldo no se edita: anúlala y vuelve a actualizar el saldo.');
  ensure(action.title.trim(), 'Escribe un título.');
  ensure(Number.isSafeInteger(action.amount) && action.amount > 0, 'El importe debe ser positivo.');
  ensure(validDate(action.effectiveDate), 'La fecha debe ser válida (DD/MM/AAAA).');
  ensure(Number.isFinite(Date.parse(action.recordedAt)), 'No se pudo determinar la fecha de registro.');
  const title = action.title.trim();
  const detail = action.detail.trim();
  const changes = [
    title !== op.title && `Título: «${op.title}» → «${title}»`,
    action.effectiveDate !== op.effectiveDate && `Fecha: ${op.effectiveDate} → ${action.effectiveDate}`,
    detail !== op.detail && 'Detalle actualizado',
  ].filter((item): item is string => !!item);
  ensure(changes.length > 0 || action.amount !== op.amount, 'No hay cambios que guardar.');
  next.operations = state.operations.map(item => item.id !== op.id ? item : { ...item, title, detail, amount: action.amount,
    effectiveDate: action.effectiveDate, cash: op.cash === 0 ? 0 : op.kind === 'expense' ? -action.amount : action.amount,
    revisions: [...(item.revisions ?? []), { before: item.amount, after: action.amount, title: 'Edición',
      detail: [...changes, action.reason.trim()].filter(Boolean).join('. '), recordedAt: action.recordedAt }] });
  ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
  return next;
}
