import type { Debt, FinanceAction, FinanceState, Operation, Person, Revision, Void } from '@/domain/finance';

/** Escritura atómica que lleva SQLite del estado anterior al siguiente. Sin dependencias de SQLite: se prueba en Node. */
export type Write =
  | { type: 'person'; person: Person }
  | { type: 'debt'; debt: Debt }
  | { type: 'debtMandatory'; id: string; mandatory: boolean }
  | { type: 'operation'; operation: Operation }
  | { type: 'operationAmount'; id: string; amount: number; cash: number }
  | { type: 'revision'; operationId: string; revision: Revision }
  | { type: 'void'; id: string; voided: Void }
  | { type: 'command'; id: string; actionType: FinanceAction['type']; appliedAt: string };

function fail(message: string): never {
  throw new Error(`Cambio no soportado por el guardado: ${message}`);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function planTransition(previous: FinanceState, next: FinanceState, action: FinanceAction, appliedAt: string): Write[] {
  if (previous === next) return [];
  const writes: Write[] = [];

  const people = new Map(previous.people.map(item => [item.id, item]));
  for (const person of next.people) {
    const before = people.get(person.id);
    if (!before) writes.push({ type: 'person', person });
    else if (!same(before, person)) fail(`persona ${person.id} modificada`);
  }
  if (next.people.length < previous.people.length) fail('personas eliminadas');

  const debts = new Map(previous.debts.map(item => [item.id, item]));
  for (const debt of next.debts) {
    const before = debts.get(debt.id);
    if (!before) { writes.push({ type: 'debt', debt }); continue; }
    if (before.mandatory !== debt.mandatory) writes.push({ type: 'debtMandatory', id: debt.id, mandatory: debt.mandatory });
    if (!same({ ...before, mandatory: debt.mandatory }, debt)) fail(`pendiente ${debt.id} modificado`);
  }
  if (next.debts.length < previous.debts.length) fail('pendientes eliminados');

  const operations = new Map(previous.operations.map(item => [item.id, item]));
  const created: Write[] = [];
  const updated: Write[] = [];
  for (const operation of next.operations) {
    const before = operations.get(operation.id);
    if (!before) {
      if (operation.revisions?.length || operation.voided) fail(`movimiento nuevo ${operation.id} con historial`);
      created.push({ type: 'operation', operation });
      continue;
    }
    if (before.amount !== operation.amount || before.cash !== operation.cash)
      updated.push({ type: 'operationAmount', id: operation.id, amount: operation.amount, cash: operation.cash });
    const oldRevisions = before.revisions ?? [];
    const newRevisions = operation.revisions ?? [];
    if (!same(oldRevisions, newRevisions.slice(0, oldRevisions.length))) fail(`correcciones de ${operation.id} reescritas`);
    for (const revision of newRevisions.slice(oldRevisions.length)) updated.push({ type: 'revision', operationId: operation.id, revision });
    if (operation.voided && !before.voided) updated.push({ type: 'void', id: operation.id, voided: operation.voided });
    if (before.voided && !same(before.voided, operation.voided)) fail(`anulación de ${operation.id} modificada`);
    const { amount: _a, cash: _c, revisions: _r, voided: _v, ...restBefore } = before;
    const { amount: _a2, cash: _c2, revisions: _r2, voided: _v2, ...restAfter } = operation;
    if (!same(restBefore, restAfter)) fail(`movimiento ${operation.id} modificado`);
  }
  if (next.operations.length < previous.operations.length) fail('movimientos eliminados');

  writes.push(...created, ...updated);
  if (next.applied.includes(action.id) && !previous.applied.includes(action.id))
    writes.push({ type: 'command', id: action.id, actionType: action.type, appliedAt });
  return writes;
}
