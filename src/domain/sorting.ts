import { isValid, nameKey, personTotals, type FinanceState, type Operation, type Person } from './finance';

/**
 * Orden de las listas (2.3b). Un solo criterio activo a la vez + su sentido.
 * - name: por nombre (A–Z), sin tildes ni mayúsculas; empate por id (orden estable).
 * - money: por saldo neto con la persona (me debe − le debo). Descendente: primero quien más me debe;
 *   ascendente: primero a quien más debo. Empate: primero quien mueve más (bruto), luego el nombre.
 * - activity: por la fecha del último movimiento válido (fecha efectiva, luego la de registro).
 *   Quien no tiene movimientos válidos va siempre al final, por nombre.
 */
export type SortKey = 'name' | 'money' | 'activity';
export type SortOrder = 'asc' | 'desc';
export type ListSort = { key: SortKey; order: SortOrder };

/** El sentido «natural» de cada criterio: A–Z, mayor primero, más reciente primero. */
export function defaultOrder(key: SortKey): SortOrder {
  return key === 'name' ? 'asc' : 'desc';
}

export function comparePersonNames(a: Person, b: Person): number {
  const ka = nameKey(a.name), kb = nameKey(b.name);
  return ka < kb ? -1 : ka > kb ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function personBalance(state: FinanceState, personId: string) {
  const { receivable, payable } = personTotals(state, personId);
  return { receivable, payable, net: receivable - payable, gross: receivable + payable };
}

/** Movimientos de una persona: los suyos directos y los de sus deudas. */
export function personOperations(state: FinanceState, personId: string): Operation[] {
  const debts = new Set(state.debts.filter(debt => debt.personId === personId).map(debt => debt.id));
  return state.operations.filter(op => op.personId === personId || (!!op.debtId && debts.has(op.debtId)));
}

export function personLastActivity(state: FinanceState, personId: string): { effectiveDate: string; recordedAt: string } | undefined {
  let last: Operation | undefined;
  for (const op of personOperations(state, personId)) {
    if (!isValid(op)) continue;
    if (!last || op.effectiveDate > last.effectiveDate || (op.effectiveDate === last.effectiveDate && op.recordedAt > last.recordedAt)) last = op;
  }
  return last && { effectiveDate: last.effectiveDate, recordedAt: last.recordedAt };
}

export function sortPeople(state: FinanceState, people: Person[], sort: ListSort): Person[] {
  const flip = sort.order === 'asc' ? 1 : -1;
  if (sort.key === 'name') return [...people].sort((a, b) => flip * comparePersonNames(a, b));
  if (sort.key === 'money') {
    const balance = new Map(people.map(person => [person.id, personBalance(state, person.id)]));
    return [...people].sort((a, b) => {
      const x = balance.get(a.id)!, y = balance.get(b.id)!;
      return flip * (x.net - y.net) || y.gross - x.gross || comparePersonNames(a, b);
    });
  }
  const activity = new Map(people.map(person => [person.id, personLastActivity(state, person.id)]));
  return [...people].sort((a, b) => {
    const x = activity.get(a.id), y = activity.get(b.id);
    if (!x || !y) return x ? -1 : y ? 1 : comparePersonNames(a, b);
    const cmp = x.effectiveDate.localeCompare(y.effectiveDate) || x.recordedAt.localeCompare(y.recordedAt);
    return flip * cmp || comparePersonNames(a, b);
  });
}

/** Filtro de Personas: con deudas (cualquier sentido), solo me deben, solo debo, o todas. */
export type PeopleFilter = 'pending' | 'receivable' | 'payable' | 'all';
export function filterPeople(state: FinanceState, people: Person[], filter: PeopleFilter): Person[] {
  if (filter === 'all') return people;
  return people.filter(person => {
    const { receivable, payable } = personTotals(state, person.id);
    return filter === 'receivable' ? receivable > 0 : filter === 'payable' ? payable > 0 : receivable > 0 || payable > 0;
  });
}

/** Movimientos por fecha: desc = más recientes primero (el orden de siempre); asc = los más antiguos primero. */
export function sortOperationsByDate(operations: Operation[], order: SortOrder): Operation[] {
  const flip = order === 'asc' ? 1 : -1;
  return [...operations].sort((a, b) => flip * (a.effectiveDate.localeCompare(b.effectiveDate) || a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id)));
}

/**
 * Período de Movimientos (2.3b, 06/12): para no saturar la lista se ve un tramo de fechas.
 * month = este mes · last = el mes pasado · all = todo · custom = Desde / Hasta elegidos (cualquiera puede faltar).
 * Las fechas son AAAA-MM-DD (fecha efectiva) e incluyen los dos extremos.
 */
export type PeriodKind = 'month' | 'last' | 'all' | 'custom';
export type Period = { kind: PeriodKind; from: string; to: string };

const iso = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

/** Desde / Hasta efectivos de un período, a partir de hoy (AAAA-MM-DD). '' = sin límite. */
export function periodRange(period: Period, todayIso: string): { from: string; to: string } {
  const [year, month] = todayIso.split('-').map(Number);
  if (period.kind === 'month') return { from: iso(year, month, 1), to: iso(year, month, new Date(Date.UTC(year, month, 0)).getUTCDate()) };
  if (period.kind === 'last') {
    const [y, m] = month === 1 ? [year - 1, 12] : [year, month - 1];
    return { from: iso(y, m, 1), to: iso(y, m, new Date(Date.UTC(y, m, 0)).getUTCDate()) };
  }
  if (period.kind === 'all') return { from: '', to: '' };
  // Si el usuario los escribe al revés, se ordenan: el período sigue teniendo sentido.
  return period.from && period.to && period.from > period.to ? { from: period.to, to: period.from } : { from: period.from, to: period.to };
}

export function inPeriod(operation: Operation, range: { from: string; to: string }) {
  return (!range.from || operation.effectiveDate >= range.from) && (!range.to || operation.effectiveDate <= range.to);
}
