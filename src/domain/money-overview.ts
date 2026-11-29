import { financeTotals, isValid, transferParts, type FinanceState } from './finance';

export type CalculationTerm = { label: string; amount: number; sign: '+' | '−' | '' };

/** Desgloses de lectura: no crean operaciones ni compensan los pendientes entre sí. */
export function moneyOverview(state: FinanceState) {
  const totals = financeTotals(state);
  // Una transferencia entre fuentes no es entrada ni salida de Mi dinero.
  const valid = state.operations.filter(op => isValid(op) && transferParts(state, op).length === 0);
  const income = valid.reduce((sum, op) => sum + Math.max(0, op.cash), 0);
  const expense = valid.reduce((sum, op) => sum + Math.max(0, -op.cash), 0);
  const otherPayments = totals.payable - totals.mandatory;
  const current: CalculationTerm = { label: 'Disponible actual', amount: totals.current, sign: '' };
  const collect: CalculationTerm = { label: 'Por cobrar', amount: totals.receivable, sign: '+' };
  const mandatory: CalculationTerm = { label: 'Obligaciones pendientes', amount: totals.mandatory, sign: '−' };
  const other: CalculationTerm = { label: 'Otros pagos pendientes', amount: otherPayments, sign: '−' };
  return [
    { value: 'current', label: 'Actual', amount: totals.current, terms: [
      { label: 'Entradas realizadas', amount: income, sign: '' },
      { label: 'Salidas realizadas', amount: expense, sign: '−' },
    ] as CalculationTerm[] },
    { value: 'afterMandatory', label: 'Después de obligaciones', amount: totals.afterMandatory, terms: [current, mandatory] },
    { value: 'ifCollected', label: 'Todo cobrado', amount: totals.ifCollected, terms: [current, collect] },
    { value: 'ifPaid', label: 'Todo pagado', amount: totals.ifPaid, terms: [current, other, mandatory] },
    { value: 'debtsSettled', label: 'Deudas saldadas', amount: totals.debtsSettled, terms: [current, collect, other] },
    { value: 'ifBoth', label: 'Todo cancelado', amount: totals.ifBoth, terms: [current, collect, other, mandatory] },
  ];
}
