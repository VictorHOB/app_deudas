// Reglas independientes de React y de SQLite. Importes en centavos USD.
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
};
export type FinanceState = { people: Person[]; debts: Debt[]; operations: Operation[]; applied: string[] };
type Stamp = { id: string; effectiveDate: string; recordedAt: string };
export type FinanceAction =
  | { type: 'person'; id: string; name: string; detail: string }
  | (Stamp & { type: 'record'; kind: 'initial' | 'income' | 'expense' | Direction; personId?: string; newPerson?: { name: string; detail: string }; title: string; detail: string; amount: number; origin: Origin; mandatory: boolean; dueDate?: string; closure?: 'historical' | 'cash' })
  | (Stamp & { type: 'operate'; debtId: string; kind: 'settle' | 'increase' | 'forgive' | 'correct'; title: string; detail: string; amount: number; origin: Origin; reopen: boolean })
  | { type: 'mandatory'; id: string; debtId: string; value: boolean }
  | { type: 'void'; id: string; operationId: string; reason: string; recordedAt: string };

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
export function parseMoney(value: string) {
  const text = value.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(text)) throw new Error('Escribe un importe positivo con hasta dos decimales, sin separadores de miles.');
  const [whole, fraction = ''] = text.replace(',', '.').split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('El importe debe ser mayor que cero y estar dentro del límite numérico.');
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

/** Acción completa y pura: si falla, no modifica el estado. El mismo intento no se aplica dos veces. */
export function applyFinanceAction(state: FinanceState, action: FinanceAction): FinanceState {
  if (state.applied.includes(action.id)) return state;
  const next: FinanceState = { ...state, people: [...state.people], debts: [...state.debts], operations: [...state.operations], applied: [...state.applied, action.id] };
  if (action.type === 'person') {
    ensure(action.name.trim(), 'Escribe el nombre de la persona o empresa.');
    next.people.push({ id: `person-${action.id}`, name: action.name.trim(), detail: action.detail.trim() });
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
    if (target.debtId && group.some(op => op.kind === 'opening')) {
      const later = validFor(state, target.debtId).filter(op => !ids.has(op.id));
      ensure(later.length === 0, `Esta apertura tiene ${later.length} ${later.length === 1 ? 'movimiento posterior' : 'movimientos posteriores'}. Anúlalos primero y después la apertura.`);
    }
    const voided: Void = { at: action.recordedAt, reason: action.reason.trim() };
    next.operations = state.operations.map(op => ids.has(op.id) ? { ...op, voided } : op);
    if (target.debtId) ensure(debtTotals(next, target.debtId).pending >= 0,
      'No se puede anular: lo ya pagado, cobrado o condonado superaría lo reconocido. Anula primero esos movimientos.');
    return next;
  }
  ensure(Number.isSafeInteger(action.amount) && action.amount > 0, 'El importe debe ser positivo, en centavos.');
  ensure(validDate(action.effectiveDate), 'La fecha del movimiento debe ser válida (AAAA-MM-DD).');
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
      next.operations.push({ ...base, personId, kind: action.kind, cash: action.kind === 'expense' ? -action.amount : action.amount });
    } else {
      ensure(!action.closure || action.closure === 'historical' || action.closure === 'cash', 'El cierre no es válido.');
      ensure(!action.closure || action.origin !== 'money', 'No combines un préstamo nuevo con un cierre: registra el pago o cobro desde su ficha. Para un histórico saldado, no afectes Mi dinero.');
      ensure(!action.dueDate || validDate(action.dueDate), 'La fecha límite debe ser válida (AAAA-MM-DD).');
      const debtId = `debt-${action.id}`;
      next.debts.push({ id: debtId, personId, title: base.title, direction: action.kind,
        mandatory: action.kind === 'payable' && action.mandatory, dueDate: action.dueDate || undefined, createdAt: action.recordedAt });
      next.operations.push({ ...base, debtId, kind: 'opening', origin: action.origin, cash: cashFor(action.kind, action.origin, action.amount) });
      if (action.closure) {
        const received = action.kind === 'receivable';
        const historical = action.closure === 'historical';
        next.operations.push({ ...base, id: `${base.id}-close`, debtId, kind: 'settle',
          title: historical ? received ? 'Cobro histórico' : 'Pago histórico' : received ? 'Cobro recibido' : 'Pago realizado',
          detail: historical ? 'Ya estaba saldado al registrarlo. Sin efecto en Mi dinero.' : 'Saldado al registrar la apertura.',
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
      const cash = action.kind === 'settle' ? (debt.direction === 'receivable' ? action.amount : -action.amount)
        : action.kind === 'increase' ? cashFor(debt.direction, action.origin, action.amount) : 0;
      next.operations.push({ ...base, debtId: debt.id, kind: action.kind, cash, origin: action.kind === 'increase' ? action.origin : undefined });
    }
  }
  ensure(next.operations.every(op => Number.isSafeInteger(op.amount) && Number.isSafeInteger(op.cash)), 'El importe supera el límite permitido.');
  ensure(next.debts.every(debt => { const total = debtTotals(next, debt.id); return Number.isSafeInteger(total.total) && total.pending >= 0; }), 'La operación produciría un saldo no válido.');
  ensure(Object.values(financeTotals(next)).every(Number.isSafeInteger), 'El saldo supera el límite numérico.');
  return next;
}
