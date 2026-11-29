import type { Debt, FinanceAction, FinanceState, Operation, Person, Revision, Source, Void } from '@/domain/finance';

/** Escritura atómica que lleva SQLite del estado anterior al siguiente. Sin dependencias de SQLite: se prueba en Node. */
export type Write =
  | { type: 'person'; person: Person }
  | { type: 'personUpdate'; person: Person }
  | { type: 'debt'; debt: Debt }
  | { type: 'debtMandatory'; id: string; mandatory: boolean }
  | { type: 'debtEdit'; id: string; title: string; dueDate?: string }
  | { type: 'operation'; operation: Operation }
  | { type: 'operationAmount'; id: string; amount: number; cash: number }
  | { type: 'operationEdit'; id: string; title: string; detail: string; effectiveDate: string }
  | { type: 'revision'; operationId: string; revision: Revision }
  | { type: 'void'; id: string; voided: Void }
  | { type: 'command'; id: string; actionType: FinanceAction['type']; appliedAt: string }
  | { type: 'deleteOperation'; id: string }
  | { type: 'deleteDebt'; id: string }
  | { type: 'source'; source: Source }
  | { type: 'sourceName'; id: string; name: string }
  | { type: 'deleteSource'; id: string };

function fail(message: string): never {
  throw new Error(`Cambio no soportado por el guardado: ${message}`);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function planTransition(previous: FinanceState, next: FinanceState, action: FinanceAction, appliedAt: string): Write[] {
  if (previous === next) return [];
  const writes: Write[] = [];

  // Borrados: solo movimientos ya anulados, y deudas que se quedan sin ningún movimiento.
  const remainingOps = new Set(next.operations.map(op => op.id));
  const removedOps = previous.operations.filter(op => !remainingOps.has(op.id));
  for (const op of removedOps) {
    if (!op.voided) fail(`movimiento ${op.id} eliminado sin anular`);
    writes.push({ type: 'deleteOperation', id: op.id });
  }
  const remainingDebts = new Set(next.debts.map(debt => debt.id));
  for (const debt of previous.debts.filter(item => !remainingDebts.has(item.id))) {
    if (next.operations.some(op => op.debtId === debt.id)) fail(`deuda ${debt.id} eliminada con movimientos`);
    writes.push({ type: 'deleteDebt', id: debt.id });
  }

  // Fuentes: se crean y renombran; solo se borra una vacía y nunca la principal.
  const sources = new Map(previous.sources.map(item => [item.id, item]));
  const nextSources = new Set(next.sources.map(item => item.id));
  for (const source of previous.sources.filter(item => !nextSources.has(item.id))) {
    if (source.main) fail('fuente principal eliminada');
    if (next.operations.some(op => op.sourceId === source.id)) fail(`fuente ${source.id} eliminada con movimientos`);
    writes.push({ type: 'deleteSource', id: source.id });
  }
  for (const source of next.sources) {
    const before = sources.get(source.id);
    if (!before) writes.push({ type: 'source', source });
    else if (before.name !== source.name) writes.push({ type: 'sourceName', id: source.id, name: source.name });
    if (before && !same({ ...before, name: source.name }, source)) fail(`fuente ${source.id} modificada`);
  }

  const people = new Map(previous.people.map(item => [item.id, item]));
  for (const person of next.people) {
    const before = people.get(person.id);
    if (!before) writes.push({ type: 'person', person });
    else if (!same(before, person)) writes.push({ type: 'personUpdate', person });
  }
  if (next.people.length < previous.people.length) fail('personas eliminadas');

  const debts = new Map(previous.debts.map(item => [item.id, item]));
  for (const debt of next.debts) {
    const before = debts.get(debt.id);
    if (!before) { writes.push({ type: 'debt', debt }); continue; }
    if (before.mandatory !== debt.mandatory) writes.push({ type: 'debtMandatory', id: debt.id, mandatory: debt.mandatory });
    if (before.title !== debt.title || before.dueDate !== debt.dueDate) {
      if (action.type !== 'editDebt') fail(`pendiente ${debt.id} editado fuera de «Editar deuda»`);
      writes.push({ type: 'debtEdit', id: debt.id, title: debt.title, dueDate: debt.dueDate });
    }
    if (!same({ ...before, mandatory: debt.mandatory, title: debt.title, dueDate: debt.dueDate }, debt)) fail(`pendiente ${debt.id} modificado`);
  }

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
    if (before.title !== operation.title || before.detail !== operation.detail || before.effectiveDate !== operation.effectiveDate) {
      if (action.type !== 'editDebt' && action.type !== 'editMoney') fail(`movimiento ${operation.id} editado fuera de «Editar deuda»`);
      updated.push({ type: 'operationEdit', id: operation.id, title: operation.title, detail: operation.detail, effectiveDate: operation.effectiveDate });
    }
    const { amount: _a, cash: _c, revisions: _r, voided: _v, title: _t, detail: _d, effectiveDate: _e, ...restBefore } = before;
    const { amount: _a2, cash: _c2, revisions: _r2, voided: _v2, title: _t2, detail: _d2, effectiveDate: _e2, ...restAfter } = operation;
    if (!same(restBefore, restAfter)) fail(`movimiento ${operation.id} modificado`);
  }

  writes.push(...created, ...updated);
  if (next.applied.includes(action.id) && !previous.applied.includes(action.id))
    writes.push({ type: 'command', id: action.id, actionType: action.type, appliedAt });
  return writes;
}
