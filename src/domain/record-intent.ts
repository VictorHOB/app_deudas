import type { FinanceAction, Origin } from './finance';

type RecordKind = Extract<FinanceAction, { type: 'record' }>['kind'];
export const recordIntents = [
  { value: 'initial', label: 'YO · Saldo inicial declarado', kind: 'initial', origin: 'previous' },
  { value: 'income', label: 'YO · Ingreso recibido', kind: 'income', origin: 'previous' },
  { value: 'expense', label: 'YO · Gasto pagado', kind: 'expense', origin: 'previous' },
  { value: 'loanGiven', label: 'Préstamo nuevo · Yo entrego dinero', kind: 'receivable', origin: 'money' },
  { value: 'loanReceived', label: 'Préstamo recibido · Me entregan dinero', kind: 'payable', origin: 'money' },
  { value: 'receivable', label: 'Cobro pendiente · Me deben', kind: 'receivable', origin: 'credit' },
  { value: 'payable', label: 'Pago pendiente · Debo', kind: 'payable', origin: 'credit' },
] as const satisfies { value: string; label: string; kind: RecordKind; origin: Origin }[];

export type RecordIntent = typeof recordIntents[number]['value'];
export function recordIntent(value: RecordIntent) {
  return recordIntents.find(item => item.value === value)!;
}

export type RecordEffect = { affectMoney: boolean; closed: boolean };
export function isLoanIntent(value: RecordIntent) { return value === 'loanGiven' || value === 'loanReceived'; }
export function defaultRecordEffect(value: RecordIntent): RecordEffect {
  return { affectMoney: isLoanIntent(value), closed: false };
}
export function changeRecordEffect(value: RecordIntent, previous: RecordEffect, field: keyof RecordEffect, enabled: boolean): RecordEffect {
  const next = { ...previous, [field]: enabled };
  if (isLoanIntent(value)) {
    if (field === 'closed' && enabled) next.affectMoney = false;
    if (field === 'affectMoney' && enabled) next.closed = false;
  } else {
    if (field === 'affectMoney' && enabled) next.closed = true;
    if (field === 'closed' && !enabled) next.affectMoney = false;
  }
  return next;
}
/** La apertura reconoce el asunto; el cierre opcional conserva un hecho separado. */
export function pendingRecordEffect(value: RecordIntent, effect: RecordEffect, amount: number) {
  const config = recordIntent(value);
  const loan = isLoanIntent(value);
  const origin: Origin = loan && effect.affectMoney ? 'money' : loan || effect.closed ? 'previous' : 'credit';
  const closure: 'cash' | 'historical' | undefined = effect.closed ? effect.affectMoney ? 'cash' : 'historical' : undefined;
  const direction = config.kind === 'receivable' ? 1 : -1;
  const cash = effect.affectMoney ? (loan ? -direction : direction) * amount : 0;
  return { origin, closure, cash, remaining: effect.closed ? 0 : amount };
}
