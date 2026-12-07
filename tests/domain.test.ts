// Pruebas del motor y del plan de guardado. Ejecutar: npm run test:domain
import assert from 'node:assert/strict';

import { planTransition } from '../src/data/transition';
import { createBackup, parseBackup } from '../src/data/backup';
import { daysAgoText, daysSince, formatMoney, maskDay, maskMoney, moneyCopyText, parseDay } from '../src/domain/format';
import { FieldLimits } from '../src/domain/limits';
import { moneyOverview } from '../src/domain/money-overview';
import { defaultOrder, filterPeople, inPeriod, periodRange, personBalance, personLastActivity, sortOperationsByDate, sortPeople } from '../src/domain/sorting';
import { allocateInOrder, applyFinanceAction, creationPair, emptyState, isAdjustment, MAIN_SOURCE_ID, sourceBalance, transferParts, debtTotals, debtVoided, financeTotals, newId, offsetPlan, parseMoney, sharedParts, suggestAllocation, type FinanceAction, type FinanceState } from '../src/domain/finance';

const results: { name: string; ok: boolean; error?: string }[] = [];
function test(name: string, run: () => void) {
  try { run(); results.push({ name, ok: true }); }
  catch (error) { results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) }); }
}

const empty = (): FinanceState => emptyState();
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

function tomWithThreeDebts() {
  let s = apply(empty(), { type: 'person', id: 'tom', name: 'Tom', detail: '' });
  const personId = s.people[0].id;
  s = apply(s, record({ kind: 'receivable', amount: 1000, personId, title: 'Uno', effectiveDate: '2026-11-01' }),
    record({ kind: 'receivable', amount: 1000, personId, title: 'Dos', effectiveDate: '2026-11-02' }),
    record({ kind: 'receivable', amount: 1000, personId, title: 'Tres', effectiveDate: '2026-11-03' }));
  return { s, personId };
}
const payment = (personId: string, allocations: { debtId: string; amount: number }[]): FinanceAction =>
  ({ type: 'payment', id: id(), personId, direction: 'receivable', title: 'Cobro de Tom', detail: '', allocations, effectiveDate: '2026-11-20', recordedAt: at });

test('Pago repartido: 3 deudas de 10, cobro de 20 → dos saldadas, una con 10, +20 en un solo grupo', () => {
  const { s, personId } = tomWithThreeDebts();
  const { allocations, leftover } = suggestAllocation(s, personId, 'receivable', 2000);
  assert.deepEqual(allocations.map(item => item.amount), [1000, 1000, 0]);
  assert.equal(leftover, 0);
  const after = apply(s, payment(personId, allocations));
  assert.deepEqual(s.debts.map(debt => debtTotals(after, debt.id).pending), [0, 0, 1000]);
  assert.equal(financeTotals(after).current, 2000);
  const settles = after.operations.filter(op => op.kind === 'settle');
  assert.equal(settles.length, 2);
  assert.equal(new Set(settles.map(op => op.commandId)).size, 1);
});

test('Pago repartido: exceso o deuda de otra persona se bloquean; sugerencia indica sobrante', () => {
  const { s, personId } = tomWithThreeDebts();
  assert.equal(suggestAllocation(s, personId, 'receivable', 4000).leftover, 1000);
  assert.throws(() => apply(s, payment(personId, [{ debtId: s.debts[0].id, amount: 1500 }])), /supera lo que falta/);
  const other = apply(s, { type: 'person', id: 'ana', name: 'Ana', detail: '' }, record({ kind: 'receivable', amount: 500, personId: 'person-ana' }));
  assert.throws(() => apply(other, payment(personId, [{ debtId: lastDebt(other), amount: 100 }])), /misma persona/);
});

test('Anular un pago repartido anula todas sus partes', () => {
  const { s, personId } = tomWithThreeDebts();
  let after = apply(s, payment(personId, suggestAllocation(s, personId, 'receivable', 2000).allocations));
  after = apply(after, voidOp(after.operations.filter(op => op.kind === 'settle')[0].id));
  assert.equal(after.operations.filter(op => op.voided).length, 2);
  assert.equal(financeTotals(after).current, 0);
});

test('Eliminar anulados: un cobro anulado desaparece; lo vigente no se puede eliminar', () => {
  let s = apply(empty(), record({ kind: 'receivable', amount: 1000 }));
  s = apply(s, operate({ debtId: lastDebt(s), kind: 'settle', amount: 300 })); const pay = lastOp(s);
  assert.throws(() => apply(s, { type: 'purge', id: id(), operationIds: [pay] }), /Solo se pueden eliminar movimientos anulados/);
  s = apply(s, voidOp(pay), { type: 'purge', id: id(), operationIds: [pay] });
  assert.equal(s.operations.length, 1); assert.equal(s.debts.length, 1);
});

test('Eliminar una apertura anulada elimina la deuda completa', () => {
  let s = apply(empty(), record({ kind: 'payable', amount: 1000 }));
  s = apply(s, operate({ debtId: lastDebt(s), kind: 'settle', amount: 200 })); const pay = lastOp(s);
  const opening = s.operations[0].id;
  s = apply(s, voidOp(pay), voidOp(opening));
  const purge: FinanceAction = { type: 'purge', id: id(), operationIds: [opening] };
  const after = apply(s, purge);
  assert.equal(after.operations.length, 0); assert.equal(after.debts.length, 0);
  assert.deepEqual(planTransition(s, after, purge, at).map(w => w.type), ['deleteOperation', 'deleteOperation', 'deleteDebt', 'command']);
});

function sampleState() {
  const { s, personId } = tomWithThreeDebts();
  let after = apply(s, record({ kind: 'initial', amount: 5000 }), payment(personId, suggestAllocation(s, personId, 'receivable', 1500).allocations));
  after = apply(after, operate({ debtId: after.debts[2].id, kind: 'correct', amount: 1200, title: 'Ajuste', detail: 'Era 12' }));
  after = apply(after, voidOp(after.operations.find(op => op.kind === 'initial')!.id));
  return after;
}

test('Respaldo: exportar y volver a leer da exactamente el mismo estado', () => {
  const state = sampleState();
  const file = JSON.stringify(createBackup(state, 2, at));
  const { state: restored, summary } = parseBackup(file, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), JSON.parse(JSON.stringify(state)));
  assert.deepEqual(financeTotals(restored), financeTotals(state));
  assert.equal(summary.operations, state.operations.length);
});

test('Respaldo: rechaza archivos ajenos, de versión futura, rotos o incoherentes', () => {
  const good = createBackup(sampleState(), 2, at);
  assert.throws(() => parseBackup('no es json', 2), /JSON legible/);
  assert.throws(() => parseBackup(JSON.stringify({ ...good, app: 'otra' }), 2), /no es una copia de Give and Take/);
  assert.throws(() => parseBackup(JSON.stringify({ ...good, schemaVersion: 3 }), 2), /versión más reciente/);
  const orphan = JSON.parse(JSON.stringify(good));
  orphan.data.operations[0].debtId = 'no-existe';
  assert.throws(() => parseBackup(JSON.stringify(orphan), 2), /deuda inexistente/);
  const overpaid = JSON.parse(JSON.stringify(good));
  overpaid.data.operations.filter((op: { kind: string }) => op.kind === 'settle')[0].amount = 999999;
  assert.throws(() => parseBackup(JSON.stringify(overpaid), 2), /más pagado que reconocido/);
});

test('Editar persona: cambia nombre y detalle, conserva ID y deudas; se guarda como actualización', () => {
  const { s, personId } = tomWithThreeDebts();
  const action: FinanceAction = { type: 'editPerson', id: id(), personId, name: '  Tomás ', detail: 'Primo' };
  const after = apply(s, action);
  assert.deepEqual(after.people[0], { id: personId, name: 'Tomás', detail: 'Primo' });
  assert.equal(after.debts.filter(debt => debt.personId === personId).length, 3);
  assert.deepEqual(planTransition(s, after, action, at).map(w => w.type), ['personUpdate', 'command']);
  assert.throws(() => apply(s, { ...action, id: id(), name: ' ' }), /nombre/);
});

test('IDs únicos', () => {
  const ids = new Set(Array.from({ length: 2000 }, newId));
  assert.equal(ids.size, 2000);
});

// ───── Casos reales (copia del 26/11): pago sin dinero, compensación, gasto compartido, editar deuda ─────
const person = (name: string): FinanceAction => ({ type: 'person', id: name.toLowerCase(), name, detail: '' });
const debtOf = (state: FinanceState, title: string) => state.debts.find(debt => debt.title === title)!.id;

test('Kevin: «Cobro behemot» se sugiere para «Mtg behemot» aunque «Deuda previa» sea más antigua', () => {
  const s = apply(empty(), person('Kevin'),
    record({ kind: 'receivable', amount: 7000, personId: 'person-kevin', title: 'Deuda previa', effectiveDate: '2026-10-01' }),
    record({ kind: 'receivable', amount: 2400, personId: 'person-kevin', title: 'Mtg behemot', effectiveDate: '2026-11-20' }));
  assert.deepEqual(suggestAllocation(s, 'person-kevin', 'receivable', 2400, 'Cobro behemot').allocations.filter(item => item.amount)
    .map(item => item.debtId), [debtOf(s, 'Mtg behemot')]);
  assert.deepEqual(suggestAllocation(s, 'person-kevin', 'receivable', 2400, 'Cobro de Kevin').allocations[0].debtId, debtOf(s, 'Deuda previa'));
});

test('Pago sin dinero (histórico o en especie): reduce la deuda y no cambia Mi dinero', () => {
  const s = apply(empty(), person('Kevin'), record({ kind: 'receivable', amount: 7000, personId: 'person-kevin', title: 'Deuda previa' }));
  const viaPayment = apply(s, { type: 'payment', id: id(), personId: 'person-kevin', direction: 'receivable', title: 'Pago previo', detail: 'Antes de usar la app',
    allocations: [{ debtId: lastDebt(s), amount: 3000 }], withCash: false, effectiveDate: '2026-11-01', recordedAt: at });
  assert.equal(debtTotals(viaPayment, lastDebt(s)).pending, 4000);
  assert.equal(financeTotals(viaPayment).current, 0);
  const viaDebt = apply(s, operate({ debtId: lastDebt(s), kind: 'settle', amount: 1000, withCash: false, detail: 'Carta' }));
  assert.equal(lastOp(viaDebt) && viaDebt.operations[viaDebt.operations.length - 1].cash, 0);
  assert.equal(debtTotals(viaDebt, lastDebt(s)).pending, 6000);
});

test('Chato: compensar 27 cruza lo que le debo con lo que me debe; queda 19,21 a mi favor y Mi dinero igual', () => {
  const chato = 'person-chato';
  const s = apply(empty(), person('Chato'),
    record({ kind: 'receivable', amount: 1571, personId: chato, title: 'Temu noviembre', effectiveDate: '2026-11-01' }),
    record({ kind: 'receivable', amount: 1850, personId: chato, title: 'Mtg quito', effectiveDate: '2026-11-02' }),
    record({ kind: 'payable', amount: 2400, personId: chato, title: 'Mtg queen of Dale', effectiveDate: '2026-11-03' }),
    record({ kind: 'receivable', amount: 1200, personId: chato, title: 'Mtg cubo foil', effectiveDate: '2026-11-04' }),
    record({ kind: 'payable', amount: 300, personId: chato, title: 'Envio', effectiveDate: '2026-11-05' }));
  assert.equal(offsetPlan(s, chato, 0).max, 2700);
  const plan = offsetPlan(s, chato, 2700);
  const action: FinanceAction = { type: 'offset', id: id(), personId: chato, receivable: plan.receivable, payable: plan.payable, title: 'Compensación', detail: '', effectiveDate: '2026-11-25', recordedAt: at };
  const after = apply(s, action);
  const totals = financeTotals(after);
  assert.equal(totals.receivable, 1921);
  assert.equal(totals.payable, 0);
  assert.equal(totals.current, 0);
  assert.equal(debtTotals(after, debtOf(after, 'Temu noviembre')).pending, 0);
  assert.equal(debtTotals(after, debtOf(after, 'Mtg quito')).pending, 721);
  assert.ok(after.operations.filter(op => op.commandId === action.id).every(op => op.kind === 'settle' && op.cash === 0));
  assert.throws(() => apply(s, { ...action, id: id(), payable: [{ debtId: debtOf(s, 'Envio'), amount: 300 }] }), /sumar lo mismo/);
  const undone = apply(after, voidOp(after.operations[after.operations.length - 1].id));
  assert.equal(financeTotals(undone).payable, 2700);
});

test('Temu: gasto compartido pagado por Evelyn → le debo 216, cada amigo me debe su parte, mi parte 60,22, Mi dinero igual', () => {
  const s = apply(empty(), person('Evelyn'), person('Cinthita'), person('Drakharis'));
  const action: FinanceAction = { type: 'shared', id: id(), title: 'Temu noviembre', detail: '', payer: 'person-evelyn', myShare: 12384,
    shares: [{ personId: 'person-cinthita', amount: 6237 }, { personId: 'person-drakharis', amount: 2979 }], effectiveDate: '2026-11-25', recordedAt: at };
  const after = apply(s, action);
  const totals = financeTotals(after);
  assert.equal(totals.payable, 21600);
  assert.equal(totals.receivable, 9216);
  assert.equal(totals.current, 0);
  assert.equal(sharedParts(after, action.id).length, 3);
  // Si Evelyn también tiene parte, le debo el total menos su parte.
  const withHer = apply(s, { ...action, id: id(), shares: [...(action as { shares: { personId: string; amount: number }[] }).shares, { personId: 'person-evelyn', amount: 1000 }] });
  assert.equal(financeTotals(withHer).payable, 21600);
  assert.equal(financeTotals(withHer).receivable, 9216);
});

test('Gasto compartido pagado por mí: sale el total de Mi dinero; mi parte es gasto y el resto queda por cobrar', () => {
  const s = apply(empty(), person('Chato'), person('Kevin'), { type: 'record', id: id(), kind: 'initial', title: 'Banco', detail: '', amount: 50000, origin: 'previous', mandatory: false, effectiveDate: '2026-11-01', recordedAt: at });
  const action: FinanceAction = { type: 'shared', id: id(), title: 'Pizza', detail: '', payer: 'me', myShare: 1000,
    shares: [{ personId: 'person-chato', amount: 1000 }, { personId: 'person-kevin', amount: 1500 }], effectiveDate: '2026-11-25', recordedAt: at };
  const after = apply(s, action);
  assert.equal(financeTotals(after).current, 50000 - 3500);
  assert.equal(financeTotals(after).receivable, 2500);
  // Anular el gasto completo se bloquea si alguien ya pagó su parte.
  const paid = apply(after, operate({ debtId: after.debts.find(debt => debt.personId === 'person-chato')!.id, kind: 'settle', amount: 1000 }));
  assert.throws(() => apply(paid, voidOp(after.operations.find(op => op.commandId === action.id)!.id)), /movimiento posterior/);
  const voided = apply(after, voidOp(after.operations.find(op => op.commandId === action.id)!.id));
  assert.equal(financeTotals(voided).current, 50000);
  assert.equal(financeTotals(voided).receivable, 0);
});

test('Editar deuda: importe, fecha y título; queda constancia; se guarda como actualización; no baja de lo pagado', () => {
  let s = apply(empty(), person('Kevin'), record({ kind: 'receivable', amount: 7000, personId: 'person-kevin', title: 'Deuda previa', effectiveDate: '2026-11-25' }));
  s = apply(s, operate({ debtId: lastDebt(s), kind: 'settle', amount: 3000 }));
  const debtId = lastDebt(s);
  const action: FinanceAction = { type: 'editDebt', id: id(), debtId, title: 'Deuda previa (octubre)', detail: 'Antes de la app', amount: 8000, effectiveDate: '2026-10-01', reason: '', recordedAt: at };
  const after = apply(s, action);
  const opening = after.operations.find(op => op.debtId === debtId && op.kind === 'opening')!;
  assert.equal(opening.effectiveDate, '2026-10-01');
  assert.equal(after.debts[0].title, 'Deuda previa (octubre)');
  assert.equal(debtTotals(after, debtId).pending, 5000);
  assert.equal(opening.revisions?.length, 1);
  assert.match(opening.revisions![0].detail, /Fecha: 2026-11-25 → 2026-10-01/);
  assert.deepEqual(planTransition(s, after, action, at).map(w => w.type), ['debtEdit', 'operationAmount', 'revision', 'operationEdit', 'command']);
  assert.throws(() => apply(s, { ...action, id: id(), amount: 2000 }), /menor que lo ya pagado/);
  assert.throws(() => apply(s, { ...action, id: id(), title: 'Deuda previa', detail: '', amount: 7000, effectiveDate: '2026-11-25' }), /No hay cambios/);
  // Fuera de «Editar deuda», el guardado rechaza cambiar textos o fechas.
  assert.throws(() => planTransition(s, after, { ...action, type: 'mandatory', value: false } as unknown as FinanceAction, at), /fuera de «Editar deuda»/);
});

test('Editar un histórico ya saldado mantiene su cierre al mismo importe', () => {
  const s = apply(empty(), person('Ariel'), record({ kind: 'receivable', amount: 1936, personId: 'person-ariel', title: 'Temu', closure: 'historical' }));
  const after = apply(s, { type: 'editDebt', id: id(), debtId: lastDebt(s), title: 'Temu', detail: '', amount: 2000, effectiveDate: '2026-10-15', reason: 'Monto real', recordedAt: at });
  assert.equal(debtTotals(after, lastDebt(s)).pending, 0);
  assert.equal(debtTotals(after, lastDebt(s)).total, 2000);
});

test('Orden elegido: 10, 12, 15 y cobro de 25 → según el orden en que se tocan', () => {
  const s = apply(empty(), person('Ana'),
    record({ kind: 'receivable', amount: 1000, personId: 'person-ana', title: 'Diez' }),
    record({ kind: 'receivable', amount: 1200, personId: 'person-ana', title: 'Doce' }),
    record({ kind: 'receivable', amount: 1500, personId: 'person-ana', title: 'Quince' }));
  const [d10, d12, d15] = ['Diez', 'Doce', 'Quince'].map(title => debtOf(s, title));
  const pay = (order: string[]) => apply(s, { type: 'payment', id: id(), personId: 'person-ana', direction: 'receivable', title: 'Cobro', detail: '',
    allocations: allocateInOrder(s, order, 2500).allocations.filter(item => item.amount > 0), effectiveDate: '2026-11-25', recordedAt: at });
  const left = (state: FinanceState) => [d10, d12, d15].map(debt => debtTotals(state, debt).pending);
  assert.deepEqual(left(pay([d15, d10])), [0, 1200, 0]);
  assert.deepEqual(left(pay([d15, d12])), [1000, 200, 0]);
  assert.deepEqual(left(pay([d12, d15])), [1000, 0, 200]);
});

test('Editar movimiento de Mi dinero: saldo inicial 522,94 → 500; gasto cambia de signo correctamente', () => {
  const s = apply(empty(), record({ kind: 'initial', amount: 52294, title: 'Pichincha' }), record({ kind: 'expense', amount: 500, title: 'Almuerzo' }));
  const initial = s.operations[0].id;
  const action: FinanceAction = { type: 'editMoney', id: id(), operationId: initial, title: 'Pichincha', detail: '', amount: 50000, effectiveDate: '2026-11-01', reason: 'Saldo real', recordedAt: at };
  const after = apply(s, action);
  assert.equal(financeTotals(after).current, 50000 - 500);
  assert.equal(after.operations[0].revisions?.length, 1);
  assert.deepEqual(planTransition(s, after, action, at).map(w => w.type), ['operationAmount', 'revision', 'command']);
  const lunch = apply(s, { ...action, id: id(), operationId: s.operations[1].id, title: 'Almuerzo', amount: 800 });
  assert.equal(financeTotals(lunch).current, 52294 - 800);
  assert.throws(() => apply(empty(), person('Ana'), record({ kind: 'receivable', amount: 100, personId: 'person-ana' }), { ...action, id: id(), operationId: 'x' }), /No se encuentra/);
});

// ───────────── Fuentes de financiamiento (2.2) ─────────────
const newSource = (name: string): FinanceAction => ({ type: 'source', id: id(), name, createdAt: at });
const balanceTo = (sourceId: string, balance: number): FinanceAction => ({ type: 'balance', id: id(), sourceId, balance, detail: '', effectiveDate: '2026-11-20', recordedAt: at });

test('Actualizar saldo: de 100 a 150 registra +50 con «Actualización de saldo a $150,00»', () => {
  let s = apply(empty(), record({ kind: 'income', amount: 10000 }));
  s = apply(s, balanceTo(MAIN_SOURCE_ID, 15000));
  const op = s.operations[s.operations.length - 1];
  assert.equal(op.cash, 5000); assert.equal(op.kind, 'income'); assert.equal(op.sourceId, MAIN_SOURCE_ID);
  assert.match(op.title, /^Actualización de saldo a \$\s?150,00$/);
  s = apply(s, balanceTo(MAIN_SOURCE_ID, 12000));
  assert.equal(s.operations[s.operations.length - 1].cash, -3000);
  assert.equal(financeTotals(s).current, 12000);
  assert.throws(() => apply(s, balanceTo(MAIN_SOURCE_ID, 12000)), /no hay nada que actualizar/);
});

test('Fuentes: nombre único (sin importar mayúsculas ni tildes); la principal no se elimina', () => {
  let s = apply(empty(), newSource('Caja chica'));
  const caja = s.sources[1].id;
  assert.throws(() => apply(s, newSource('  CAJA  chíca ')), /Ya hay una fuente/);
  assert.throws(() => apply(s, { type: 'editSource', id: id(), sourceId: caja, name: 'principal' }), /Ya hay una fuente/);
  s = apply(s, { type: 'editSource', id: id(), sourceId: MAIN_SOURCE_ID, name: 'Banco' });
  assert.equal(s.sources[0].name, 'Banco');
  assert.throws(() => apply(s, { type: 'deleteSource', id: id(), sourceId: MAIN_SOURCE_ID }), /principal no se puede eliminar/);
  const used = apply(s, record({ kind: 'expense', amount: 100, sourceId: caja }));
  assert.throws(() => apply(used, { type: 'deleteSource', id: id(), sourceId: caja }), /tiene movimientos/);
  const removed = apply(s, { type: 'deleteSource', id: id(), sourceId: caja });
  assert.equal(removed.sources.length, 1);
});

test('Transferir: Banco 300 → Caja 50; Mi dinero igual y no cuenta como entrada ni salida', () => {
  let s = apply(empty(), newSource('Caja'), record({ kind: 'income', amount: 30000 }));
  const caja = s.sources[1].id;
  const before = moneyOverview(s)[0].terms.map(term => term.amount);
  s = apply(s, { type: 'transfer', id: id(), fromSourceId: MAIN_SOURCE_ID, toSourceId: caja, amount: 5000, title: 'Retiro', detail: '', effectiveDate: '2026-11-21', recordedAt: at });
  assert.equal(sourceBalance(s, MAIN_SOURCE_ID), 25000); assert.equal(sourceBalance(s, caja), 5000);
  assert.equal(financeTotals(s).current, 30000);
  assert.deepEqual(moneyOverview(s)[0].terms.map(term => term.amount), before);
  const leg = s.operations[s.operations.length - 1];
  assert.equal(transferParts(s, leg).length, 2);
  assert.throws(() => apply(s, { type: 'editMoney', id: id(), operationId: leg.id, title: 'x', detail: '', amount: 1, effectiveDate: '2026-11-21', reason: '', recordedAt: at }), /transferencia no se edita/);
  s = apply(s, voidOp(leg.id));
  assert.equal(sourceBalance(s, caja), 0); assert.equal(sourceBalance(s, MAIN_SOURCE_ID), 30000);
  assert.throws(() => apply(s, { type: 'transfer', id: id(), fromSourceId: caja, toSourceId: caja, amount: 1, title: 'x', detail: '', effectiveDate: '2026-11-21', recordedAt: at }), /dos fuentes distintas/);
});

test('Histórico y fuente elegida: la entrada histórica no cambia el saldo; cobros y gastos compartidos van a su fuente', () => {
  let s = apply(empty(), newSource('Caja'));
  const caja = s.sources[1].id;
  s = apply(s, record({ kind: 'income', amount: 4000, withCash: false, sourceId: caja }));
  const historical = s.operations[0];
  assert.equal(historical.cash, 0); assert.equal(historical.sourceId, caja); assert.equal(sourceBalance(s, caja), 0);
  const edited = apply(s, { type: 'editMoney', id: id(), operationId: historical.id, title: 'Sueldo', detail: '', amount: 4500, effectiveDate: '2026-11-01', reason: '', recordedAt: at });
  assert.equal(edited.operations[0].cash, 0);
  s = apply(s, person('Ana'), record({ kind: 'receivable', amount: 2000, personId: 'person-ana', origin: 'money', sourceId: caja }));
  assert.equal(sourceBalance(s, caja), -2000);
  const debt = lastDebt(s);
  s = apply(s, operate({ debtId: debt, kind: 'settle', amount: 2000, sourceId: MAIN_SOURCE_ID }));
  assert.equal(sourceBalance(s, MAIN_SOURCE_ID), 2000); assert.equal(sourceBalance(s, caja), -2000);
  s = apply(s, { type: 'shared', id: id(), title: 'Cena', detail: '', payer: 'me', myShare: 1000, shares: [{ personId: 'person-ana', amount: 1000 }], sourceId: caja, effectiveDate: '2026-11-22', recordedAt: at });
  assert.equal(sourceBalance(s, caja), -4000);
  assert.equal(financeTotals(s).current, sourceBalance(s, MAIN_SOURCE_ID) + sourceBalance(s, caja));
  assert.throws(() => apply(s, record({ kind: 'expense', amount: 1, sourceId: 'no-existe' })), /fuente existente/);
});

test('Fuentes: plan de guardado y copias anteriores (sin fuentes) se importan en la principal', () => {
  const create = newSource('Caja');
  const s = apply(empty(), create);
  assert.deepEqual(planTransition(empty(), s, create, at).map(w => w.type), ['source', 'command']);
  const rename: FinanceAction = { type: 'editSource', id: id(), sourceId: MAIN_SOURCE_ID, name: 'Banco' };
  assert.deepEqual(planTransition(s, apply(s, rename), rename, at).map(w => w.type), ['sourceName', 'command']);
  const old = JSON.parse(JSON.stringify(createBackup(sampleState(), 2, at)));
  delete old.data.sources;
  old.data.operations.forEach((op: { sourceId?: string }) => { delete op.sourceId; });
  const { state } = parseBackup(JSON.stringify(old), 3);
  assert.deepEqual(state.sources.map(source => source.id), [MAIN_SOURCE_ID]);
  assert.equal(sourceBalance(state, MAIN_SOURCE_ID), financeTotals(state).current);
  const roundTrip = parseBackup(JSON.stringify(createBackup(s, 3, at)), 3).state;
  assert.deepEqual(roundTrip.sources, s.sources);
});

test('Fecha escrita: DD/MM/AAAA con barras automáticas; fechas inexistentes se rechazan', () => {
  assert.equal(maskDay('29112026'), '29/11/2026');
  assert.equal(maskDay('2a9/1'), '29/1');
  assert.equal(parseDay('29/11/2026'), '2026-11-29');
  assert.equal(parseDay('31/02/2026'), '');
  assert.equal(parseDay('29/11/20'), '');
});

test('Fecha escrita: una «/» tras un dígito lo completa con cero; la «/» final solo si se escribió', () => {
  const cases: [string, string][] = [['5/', '05/'], ['5/3/2026', '05/03/2026'], ['05/3/', '05/03/'], ['5//', '05/'], ['/', ''],
    ['05', '05'], ['12/5/20261', '12/05/2026'], ['05/03/2026/', '05/03/2026'], ['ab-12', '12']];
  for (const [input, output] of cases) assert.equal(maskDay(input), output, input);
});

test('Importe escrito: solo dinero, coma decimal y como mucho 2 decimales', () => {
  const cases: [string, string][] = [['', ''], ['abc', ''], ['25.', '25,'], ['25,505', '25,50'], ['25,5,', '25,5'], ['007', '7'],
    ['00,5', '0,5'], [',5', '0,5'], ['0', '0'], ['$ 1.250,50', '1250,50'], ['1,250.50', '1250,50'], ['1.250.000', '1250000'],
    ['1,250', '1,25'], ['-5', '5'], ['1 250', '1250'], ['12345678901', '123456789']];
  for (const [input, output] of cases) assert.equal(maskMoney(input), output, input);
});

test('parseMoney: máximo $999.999,99, coma final y cero solo para saldos', () => {
  assert.equal(parseMoney('999999,99'), FieldLimits.maxAmountCents);
  assert.equal(parseMoney('25,'), 2500);
  assert.equal(parseMoney('25.5'), 2550);
  assert.throws(() => parseMoney('1000000'), /máximo/);
  assert.throws(() => parseMoney('0'), /mayor que cero/);
  assert.equal(parseMoney('0,00', true), 0);
  assert.throws(() => parseMoney('1,234'));
});

test('Período de Movimientos: este mes, mes pasado (cruza el año), todo y Desde/Hasta', () => {
  assert.deepEqual(periodRange({ kind: 'month', from: '', to: '' }, '2026-02-15'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(periodRange({ kind: 'month', from: '', to: '' }, '2028-02-03'), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(periodRange({ kind: 'last', from: '', to: '' }, '2027-01-10'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(periodRange({ kind: 'all', from: '2026-01-01', to: '' }, '2026-12-06'), { from: '', to: '' });
  assert.deepEqual(periodRange({ kind: 'custom', from: '2026-12-31', to: '2026-12-01' }, '2026-12-06'), { from: '2026-12-01', to: '2026-12-31' });
  const op = { effectiveDate: '2026-11-30' } as Parameters<typeof inPeriod>[0];
  assert.equal(inPeriod(op, { from: '2026-11-30', to: '2026-11-30' }), true);
  assert.equal(inPeriod(op, { from: '2026-12-01', to: '' }), false);
  assert.equal(inPeriod(op, { from: '', to: '2026-11-29' }), false);
  assert.equal(inPeriod(op, { from: '', to: '' }), true);
});

// ───────────── 2.3: gasto compartido sin dinero, ajustes de saldo, sin huérfanos ─────────────
const sharedAction = (input: Partial<Extract<FinanceAction, { type: 'shared' }>>): FinanceAction => ({ type: 'shared', id: id(), title: 'Compra en línea', detail: '',
  payer: 'me', myShare: 0, shares: [], effectiveDate: '2026-11-22', recordedAt: at, ...input });

test('Gasto compartido sin dinero: Mi dinero igual, deudas «previous»; corregir no mueve el saldo y el cobro sí', () => {
  let s = apply(empty(), person('Ana'), person('Luis'), record({ kind: 'income', amount: 10000 }));
  const before = financeTotals(s).current;
  s = apply(s, sharedAction({ myShare: 1000, shares: [{ personId: 'person-ana', amount: 2000 }, { personId: 'person-luis', amount: 3000 }], withCash: false }));
  assert.equal(financeTotals(s).current, before);
  const parts = sharedParts(s, s.operations[s.operations.length - 1].commandId);
  assert.equal(parts.length, 3);
  assert.ok(parts.filter(op => op.kind === 'opening').every(op => op.origin === 'previous' && op.cash === 0));
  assert.equal(parts.find(op => op.kind === 'expense')?.cash, 0);
  assert.equal(financeTotals(s).receivable, 5000);
  const anaDebt = s.debts.find(debt => debt.personId === 'person-ana')!.id;
  s = apply(s, operate({ debtId: anaDebt, kind: 'correct', amount: 2500 }));
  assert.equal(financeTotals(s).current, before);
  s = apply(s, operate({ debtId: anaDebt, kind: 'settle', amount: 2500 }));
  assert.equal(financeTotals(s).current, before + 2500);
});

test('Gasto compartido: con la tarjeta de otra persona (pagó ella) y mi parte en 0', () => {
  const s = apply(empty(), person('Ana'), person('Luis'), sharedAction({ payer: 'person-ana', myShare: 0, shares: [{ personId: 'person-luis', amount: 4000 }] }));
  assert.equal(financeTotals(s).current, 0);
  assert.equal(financeTotals(s).payable, 4000);
  assert.equal(financeTotals(s).receivable, 4000);
  assert.throws(() => apply(s, sharedAction({ payer: 'person-ana', shares: [{ personId: 'person-luis', amount: 1 }], withCash: false })), /otra persona/);
  const mine = apply(empty(), person('Ana'), person('Luis'), sharedAction({ myShare: 0, shares: [{ personId: 'person-ana', amount: 1000 }, { personId: 'person-luis', amount: 1000 }] }));
  assert.equal(financeTotals(mine).current, -2000);
  assert.equal(sharedParts(mine, mine.operations[0].commandId).length, 2);
});

test('Actualizar saldo no cuenta como entrada ni salida y no se edita', () => {
  let s = apply(empty(), record({ kind: 'income', amount: 10000 }));
  s = apply(s, { type: 'balance', id: id(), sourceId: MAIN_SOURCE_ID, balance: 80000, detail: '', effectiveDate: '2026-11-20', recordedAt: at });
  const adjust = s.operations[s.operations.length - 1];
  assert.equal(adjust.purpose, 'adjust');
  assert.ok(isAdjustment(adjust));
  assert.equal(moneyOverview(s)[0].terms[0].amount, 10000);
  assert.equal(financeTotals(s).current, 80000);
  assert.throws(() => apply(s, { type: 'editMoney', id: id(), operationId: adjust.id, title: 'x', detail: '', amount: 1, effectiveDate: '2026-11-20', reason: '', recordedAt: at }), /actualización de saldo no se edita/);
  const old = JSON.parse(JSON.stringify(createBackup(s, 3, at)));
  old.data.operations.forEach((op: { purpose?: string }) => { delete op.purpose; });
  assert.equal(parseBackup(JSON.stringify(old), 4).state.operations.filter(op => op.purpose === 'adjust').length, 1);
  assert.equal(parseBackup(JSON.stringify(createBackup(s, 4, at)), 4).state.operations[1].purpose, 'adjust');
});

test('Una entrada o salida ya no lleva persona (sin movimientos huérfanos nuevos)', () => {
  const s = apply(empty(), person('Ana'));
  assert.throws(() => apply(s, record({ kind: 'expense', amount: 100, personId: 'person-ana' })), /no lleva persona/);
  assert.throws(() => apply(s, record({ kind: 'income', amount: 100, newPerson: { name: 'Luis', detail: '' } })), /no lleva persona/);
});

// ───────────── 2.3: nueva deuda con dos ejes (¿mueve mi dinero? × ¿ya pagada?) ─────────────
const debtWith = (kind: 'receivable' | 'payable', moved: boolean, paid: boolean, extra: Partial<Extract<FinanceAction, { type: 'record' }>> = {}) =>
  record({ kind, amount: 1000, personId: 'person-pepe', origin: moved ? 'money' : 'previous', closure: paid ? 'cash' : undefined, ...extra });

test('Nueva deuda: las 4 combinaciones en los dos sentidos dejan Mi dinero como se espera', () => {
  const base = apply(empty(), person('Pepe'), record({ kind: 'income', amount: 10000 }));
  const expected: Record<string, [number, number]> = { // [Mi dinero, pendiente]
    'receivable-true-false': [9000, 1000], 'receivable-false-false': [10000, 1000], 'receivable-true-true': [10000, 0], 'receivable-false-true': [11000, 0],
    'payable-true-false': [11000, 1000], 'payable-false-false': [10000, 1000], 'payable-true-true': [10000, 0], 'payable-false-true': [9000, 0],
  };
  for (const [key, [money, pending]] of Object.entries(expected)) {
    const [kind, moved, paid] = key.split('-');
    const s = apply(base, debtWith(kind as 'receivable' | 'payable', moved === 'true', paid === 'true'));
    assert.equal(financeTotals(s).current, money, key);
    assert.equal(debtTotals(s, lastDebt(s)).pending, pending, key);
  }
});

test('Préstamo ya devuelto al registrar: no cuenta como entrada ni salida, misma fuente, se anula junto', () => {
  let s = apply(empty(), person('Pepe'), newSource('Caja'), record({ kind: 'income', amount: 10000 }));
  const caja = s.sources[1].id;
  const before = moneyOverview(s)[0].terms.map(term => term.amount);
  s = apply(s, debtWith('receivable', true, true, { sourceId: caja }));
  const pair = creationPair(s, s.operations[s.operations.length - 1]);
  assert.equal(pair.length, 2);
  assert.ok(pair.every(op => op.sourceId === caja));
  assert.equal(sourceBalance(s, caja), 0);
  assert.deepEqual(moneyOverview(s)[0].terms.map(term => term.amount), before);
  const paidCash = apply(empty(), person('Pepe'), debtWith('receivable', false, true));
  assert.equal(moneyOverview(paidCash)[0].terms[0].amount, 1000);
  s = apply(s, voidOp(pair[0].id));
  assert.equal(financeTotals(s).current, 10000);
  assert.ok(s.operations.filter(op => pair.some(part => part.id === op.id)).every(op => op.voided));
});

test('Nueva deuda ya pagada: fecha propia del pago, sin vencimiento ni obligatorio, «Corregir» remite a Editar deuda', () => {
  const s = apply(empty(), person('Pepe'), debtWith('receivable', false, true, { effectiveDate: '2026-03-01', closedOn: '2026-11-29' }));
  const close = s.operations.find(op => op.kind === 'settle')!;
  assert.equal(close.effectiveDate, '2026-11-29');
  assert.throws(() => apply(empty(), person('Pepe'), debtWith('receivable', false, true, { effectiveDate: '2026-03-01', closedOn: '2026-02-01' })), /fecha del pago/);
  assert.throws(() => apply(empty(), person('Pepe'), debtWith('receivable', false, false, { closedOn: '2026-11-29' })), /fecha del pago/);
  assert.throws(() => apply(empty(), person('Pepe'), debtWith('payable', false, true, { dueDate: '2026-12-01' })), /no lleva pago obligatorio ni vencimiento/);
  assert.throws(() => apply(empty(), person('Pepe'), debtWith('receivable', true, false, { closure: 'historical' })), /también entra a Mi dinero/);
  assert.throws(() => apply(s, operate({ debtId: lastDebt(s), kind: 'correct', amount: 1500 })), /Editar deuda/);
  // Editar deuda: el pago con fecha propia conserva su fecha y su signo; sigue saldada.
  const edited = apply(s, { type: 'editDebt', id: id(), debtId: lastDebt(s), title: 'Registro', detail: '', amount: 1500, effectiveDate: '2026-04-01', reason: '', recordedAt: at });
  assert.equal(edited.operations.find(op => op.kind === 'settle')!.effectiveDate, '2026-11-29');
  assert.equal(debtTotals(edited, lastDebt(edited)).pending, 0);
  assert.equal(financeTotals(edited).current, 1500);
});

test('Deuda ya devuelta: editar el importe mantiene el par en neto 0; los históricos antiguos siguen en 0/0', () => {
  let s = apply(empty(), person('Pepe'), debtWith('payable', true, true));
  s = apply(s, { type: 'editDebt', id: id(), debtId: lastDebt(s), title: 'Registro', detail: '', amount: 2500, effectiveDate: '2026-11-01', reason: '', recordedAt: at });
  assert.equal(financeTotals(s).current, 0);
  assert.equal(creationPair(s, s.operations[0]).length, 2);
  const old = apply(empty(), person('Pepe'), debtWith('receivable', false, true, { closure: 'historical' }));
  assert.equal(financeTotals(old).current, 0);
  assert.equal(debtTotals(old, lastDebt(old)).pending, 0);
  const roundTrip = parseBackup(JSON.stringify(createBackup(s, 4, at)), 4).state;
  assert.equal(financeTotals(roundTrip).current, 0);
});

// ───────────── 2.3b: ordenar y filtrar ─────────────
test('Ordenar personas por nombre: sin tildes ni mayúsculas, estable y en los dos sentidos', () => {
  const s = apply(empty(), person('Luis'), { type: 'person', id: 'x2', name: 'ángel', detail: '' }, person('Ana'), { type: 'person', id: 'x1', name: 'Ana ', detail: '' });
  const names = (order: 'asc' | 'desc') => sortPeople(s, s.people, { key: 'name', order }).map(p => p.id);
  assert.deepEqual(names('asc'), ['person-ana', 'person-x1', 'person-x2', 'person-luis']);
  assert.deepEqual(names('desc'), ['person-luis', 'person-x2', 'person-x1', 'person-ana']);
  assert.equal(defaultOrder('name'), 'asc');
  assert.equal(defaultOrder('money'), 'desc');
  assert.equal(defaultOrder('activity'), 'desc');
});

test('Ordenar por dinero: neto (me debe − le debo); empate → más movimiento; lo anulado no cuenta', () => {
  let s = apply(empty(), person('Ana'), person('Luis'), person('Marta'), person('Pepe'), person('Rosa'));
  s = apply(s, record({ kind: 'receivable', amount: 5000, personId: 'person-ana' }), record({ kind: 'payable', amount: 2000, personId: 'person-ana' }));
  s = apply(s, record({ kind: 'receivable', amount: 10000, personId: 'person-luis' }), record({ kind: 'payable', amount: 10000, personId: 'person-luis' }));
  s = apply(s, record({ kind: 'payable', amount: 4000, personId: 'person-marta' }));
  s = apply(s, record({ kind: 'receivable', amount: 9900, personId: 'person-rosa' })); s = apply(s, voidOp(lastOp(s)));
  assert.deepEqual(personBalance(s, 'person-ana'), { receivable: 5000, payable: 2000, net: 3000, gross: 7000 });
  const order = (o: 'asc' | 'desc') => sortPeople(s, s.people, { key: 'money', order: o }).map(p => p.name);
  // Neto: Ana 30 · Luis 0 (bruto 200) · Pepe 0 · Rosa 0 (anulada) · Marta −40.
  assert.deepEqual(order('desc'), ['Ana', 'Luis', 'Pepe', 'Rosa', 'Marta']);
  assert.deepEqual(order('asc'), ['Marta', 'Luis', 'Pepe', 'Rosa', 'Ana']);
});

test('Ordenar por actividad: último movimiento válido; sin movimientos, al final en cualquier sentido', () => {
  let s = apply(empty(), person('Ana'), person('Luis'), person('Marta'), person('Pepe'));
  s = apply(s, record({ kind: 'receivable', amount: 1000, personId: 'person-ana', effectiveDate: '2026-11-20' }));
  s = apply(s, record({ kind: 'receivable', amount: 1000, personId: 'person-luis', effectiveDate: '2026-11-05' }));
  s = apply(s, record({ kind: 'receivable', amount: 1000, personId: 'person-luis', effectiveDate: '2026-11-25' })); s = apply(s, voidOp(lastOp(s)));
  s = apply(s, record({ kind: 'payable', amount: 1000, personId: 'person-marta', effectiveDate: '2026-11-20', recordedAt: '2026-11-26T10:00:00.000Z' }));
  assert.equal(personLastActivity(s, 'person-luis')?.effectiveDate, '2026-11-05');
  assert.equal(personLastActivity(s, 'person-pepe'), undefined);
  const order = (o: 'asc' | 'desc') => sortPeople(s, s.people, { key: 'activity', order: o }).map(p => p.name);
  assert.deepEqual(order('desc'), ['Marta', 'Ana', 'Luis', 'Pepe']);
  assert.deepEqual(order('asc'), ['Luis', 'Ana', 'Marta', 'Pepe']);
});

test('Filtrar personas: con deudas, me deben, debo, todas', () => {
  let s = apply(empty(), person('Ana'), person('Luis'), person('Marta'));
  s = apply(s, record({ kind: 'receivable', amount: 1000, personId: 'person-ana' }), record({ kind: 'payable', amount: 1000, personId: 'person-marta' }));
  const ids = (f: 'pending' | 'receivable' | 'payable' | 'all') => filterPeople(s, s.people, f).map(p => p.name);
  assert.deepEqual(ids('pending'), ['Ana', 'Marta']);
  assert.deepEqual(ids('receivable'), ['Ana']);
  assert.deepEqual(ids('payable'), ['Marta']);
  assert.deepEqual(ids('all'), ['Ana', 'Luis', 'Marta']);
});

test('Movimientos por fecha: recientes primero o antiguos primero (desempate por registro)', () => {
  const s = apply(empty(), record({ kind: 'income', amount: 100, effectiveDate: '2026-11-02' }), record({ kind: 'income', amount: 200, effectiveDate: '2026-11-01' }),
    record({ kind: 'income', amount: 300, effectiveDate: '2026-11-02', recordedAt: '2026-11-26T00:00:00.000Z' }));
  assert.deepEqual(sortOperationsByDate(s.operations, 'desc').map(op => op.amount), [300, 100, 200]);
  assert.deepEqual(sortOperationsByDate(s.operations, 'asc').map(op => op.amount), [200, 100, 300]);
});

test('Última copia: días completos y texto (hoy, ayer, hace N días)', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  assert.equal(daysSince('2026-12-07T08:00:00Z', now), 0);
  assert.equal(daysSince('2026-12-06T09:59:00Z', now), 1);
  assert.equal(daysSince('2026-11-27T10:00:00Z', now), 10);
  assert.equal(daysSince('2026-12-08T10:00:00Z', now), 0, 'una fecha futura (reloj cambiado) no da negativo');
  assert.equal(daysAgoText(0), 'hoy');
  assert.equal(daysAgoText(1), 'ayer');
  assert.equal(daysAgoText(12), 'hace 12 días');
});

test('Copiar un importe: solo el número (sin signo, $ ni punto de miles)', () => {
  assert.equal(moneyCopyText('+$25,50'), '25,50');
  assert.equal(moneyCopyText('−$1.250,00'), '1250,00');
  assert.equal(moneyCopyText(' $0,00 '), '0,00');
  assert.equal(moneyCopyText(formatMoney(99999999)), '999999,99');
});

for (const result of results) console.log(`${result.ok ? '✔' : '✘'} ${result.name}${result.error ? `\n    ${result.error}` : ''}`);
const failed = results.filter(result => !result.ok).length;
console.log(`\n${results.length - failed}/${results.length} pruebas correctas`);
if (failed) process.exit(1);
