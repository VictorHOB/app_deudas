// Pruebas del motor y del plan de guardado. Ejecutar: npm run test:domain
import assert from 'node:assert/strict';

import { planTransition } from '../src/data/transition';
import { applyFinanceAction, debtTotals, debtVoided, financeTotals, newId, type FinanceAction, type FinanceState } from '../src/domain/finance';

const results: { name: string; ok: boolean; error?: string }[] = [];
function test(name: string, run: () => void) {
  try { run(); results.push({ name, ok: true }); }
  catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
}

const empty = (): FinanceState => ({ people: [], debts: [], operations: [], applied: [] });
const at = '2026-11-25T15:00:00.000Z';
let counter = 0;
const id = () => `t${++counter}`;
type RecordInput = Partial<Extract<FinanceAction, { type: 'record' }>> & Pick<Extract<FinanceAction, { type: 'record' }>, 'kind' | 'amount'>;
const record = (input: RecordInput): FinanceAction => ({ type: 'record', id: id(), effectiveDate: '2026-11-01', recordedAt: at,
  title: 'Registro', detail: '', origin: 'previous', mandatory: false, ...input });
type OperateInput = Partial<Extract<FinanceAction, { type: 'operate' }>> & Pick<Extract<FinanceAction, { type: 'operate' }>, 'kind' | 'amount' | 'debtId'>;
const operate = (input: OperateInput): FinanceAction => ({ type: 'operate', id: id(), effectiveDate: '2026-11-10', recordedAt: at,
  title: 'Operación', detail: 'Motivo', origin: 'previous', reopen: false, ...input });
const voidOp = (operationId: string, reason = 'Error de captura'): FinanceAction => ({ type: 'void', id: id(), operationId, reason, recordedAt: at });
const apply = (state: FinanceState, ...actions: FinanceAction[]) => actions.reduce(applyFinanceAction, state);
const lastDebt = (state: FinanceState) => state.debts[state.debts.length - 1].id;
const lastOp = (state: FinanceState) => state.operations[state.operations.length - 1].id;

test('Conciliación de referencia: seis modos de Mi dinero', () => {
  let s = apply(empty(), record({ kind: 'initial', amount: 30000 }));
  s = apply(s, record({ kind: 'payable', amount: 4000, origin: 'credit', mandatory: true, title: 'Luz' })); const luz = lastDebt(s);
  s = apply(s, record({ kind: 'receivable', amount: 10000, title: 'Tom' })); const tom = lastDebt(s);
  s = apply(s, record({ kind: 'payable', amount: 6000, title: 'Ana' }));
  s = apply(s, operate({ debtId: luz, kind: 'settle', amount: 1000 }), operate({ debtId: tom, kind: 'settle', amount: 2500 }),
    operate({ debtId: tom, kind: 'forgive', amount: 1500 }));
  const t = financeTotals(s);
  assert.deepEqual([t.current, t.afterMandatory, t.ifCollected, t.ifPaid, t.debtsSettled, t.ifBoth], [31500, 28500, 37500, 22500, 31500, 28500]);
  assert.deepEqual(debtTotals(s, tom), { total: 10000, settled: 2500, forgiven: 1500, closed: 4000, pending: 6000 });
});

test('El mismo intento no se aplica dos veces', () => {
  const action = record({ kind: 'income', amount: 500 });
  const once = apply(empty(), action);
  assert.equal(apply(once, action), once);
});

test('Pago mayor que el pendiente se bloquea', () => {
  const s = apply(empty(), record({ kind: 'payable', amount: 1000 }));
  assert.throws(() => apply(s, operate({ debtId: lastDebt(s), kind: 'settle', amount: 1001 })), /supera el pendiente/);
});

test('Anular un cobro erróneo: Actual 230→200, pendiente 70→100', () => {
  let s = apply(empty(), record({ kind: 'initial', amount: 30000 }), record({ kind: 'receivable', amount: 10000, origin: 'money' }));
  const loan = lastDebt(s);
  s = apply(s, operate({ debtId: loan, kind: 'settle', amount: 3000 })); const wrong = lastOp(s);
  assert.equal(financeTotals(s).current, 23000); assert.equal(debtTotals(s, loan).pending, 7000);
  s = apply(s, voidOp(wrong));
  assert.equal(financeTotals(s).current, 20000); assert.equal(debtTotals(s, loan).pending, 10000);
  assert.ok(s.operations.find(op => op.id === wrong)?.voided, 'el movimiento se conserva marcado');
  assert.throws(() => apply(s, voidOp(wrong)), /ya está anulado/);
});

test('Anular un gasto directo excluye su efecto en Mi dinero', () => {
  let s = apply(empty(), record({ kind: 'initial', amount: 10000 }), record({ kind: 'expense', amount: 2500 }));
  s = apply(s, voidOp(lastOp(s)));
  assert.equal(financeTotals(s).current, 10000);
});

test('Apertura con movimientos posteriores no se anula; sin ellos sí, y el pendiente queda cerrado', () => {
  let s = apply(empty(), record({ kind: 'payable', amount: 5000 })); const debt = lastDebt(s); const opening = lastOp(s);
  s = apply(s, operate({ debtId: debt, kind: 'settle', amount: 1000 })); const pay = lastOp(s);
  assert.throws(() => apply(s, voidOp(opening)), /movimiento posterior/);
  s = apply(s, voidOp(pay), voidOp(opening));
  assert.ok(debtVoided(s, debt)); assert.equal(financeTotals(s).payable, 0);
  assert.throws(() => apply(s, operate({ debtId: debt, kind: 'settle', amount: 100 })), /anulado/);
});

test('Histórico saldado se anula como grupo (apertura + cierre)', () => {
  let s = apply(empty(), record({ kind: 'receivable', amount: 7000, closure: 'historical' }));
  const closing = lastOp(s);
  s = apply(s, voidOp(closing));
  assert.equal(s.operations.filter(op => op.voided).length, 2);
  assert.ok(debtVoided(s, lastDebt(s)));
});

test('Aumento que respalda pagos no se puede anular', () => {
  let s = apply(empty(), record({ kind: 'payable', amount: 10000 })); const debt = lastDebt(s);
  s = apply(s, operate({ debtId: debt, kind: 'increase', amount: 5000 })); const increase = lastOp(s);
  s = apply(s, operate({ debtId: debt, kind: 'settle', amount: 12000 }));
  assert.throws(() => apply(s, voidOp(increase)), /superaría lo reconocido/);
});

test('La corrección conserva motivo corto y detalle', () => {
  let s = apply(empty(), record({ kind: 'payable', amount: 1000 }));
  s = apply(s, operate({ debtId: lastDebt(s), kind: 'correct', amount: 1500, title: 'Factura real', detail: 'Faltaba el IVA' }));
  const revision = s.operations[0].revisions?.[0];
  assert.deepEqual([revision?.title, revision?.detail, revision?.before, revision?.after], ['Factura real', 'Faltaba el IVA', 1000, 1500]);
});

test('Obligatorio solo aplica a pendientes por pagar', () => {
  const s = apply(empty(), record({ kind: 'receivable', amount: 1000, mandatory: true }));
  assert.equal(s.debts[0].mandatory, false);
  assert.throws(() => apply(s, { type: 'mandatory', id: id(), debtId: lastDebt(s), value: true }), /por pagar/);
});

test('Plan de guardado: persona nueva + pendiente + apertura + comando, en ese orden', () => {
  const action = record({ kind: 'payable', amount: 2000, newPerson: { name: 'Eva', detail: '' } });
  const next = apply(empty(), action);
  assert.deepEqual(planTransition(empty(), next, action, at).map(w => w.type), ['person', 'debt', 'operation', 'command']);
  assert.deepEqual(planTransition(next, apply(next, action), action, at), []);
});

test('Plan de guardado: corrección y anulación', () => {
  const s = apply(empty(), record({ kind: 'payable', amount: 1000 }));
  const correct = operate({ debtId: lastDebt(s), kind: 'correct', amount: 1200 });
  const corrected = apply(s, correct);
  assert.deepEqual(planTransition(s, corrected, correct, at).map(w => w.type), ['operationAmount', 'revision', 'command']);
  const voidAction = voidOp(corrected.operations[0].id);
  assert.deepEqual(planTransition(corrected, apply(corrected, voidAction), voidAction, at).map(w => w.type), ['void', 'command']);
});

test('IDs únicos', () => {
  const ids = new Set(Array.from({ length: 2000 }, newId));
  assert.equal(ids.size, 2000);
});

for (const result of results) console.log(`${result.ok ? '✔' : '✘'} ${result.name}${result.error ? `\n    ${result.error}` : ''}`);
const failed = results.filter(result => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} pruebas correctas`);
if (failed) process.exit(1);
