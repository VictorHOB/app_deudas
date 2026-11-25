import type { FinancialTone } from './palettes';
import { accountTotals, allMovements, cashTotals, movementStatus, sampleGroups, type SampleAccount } from './finance-preview';

export type PreviewDetail = { label: string; amount: number; tone: FinancialTone };
export type PreviewMode = {
  id: string;
  label: string;
  amount: number;
  caption: string;
  tone: FinancialTone;
  details: PreviewDetail[];
};

export const previewScenarios = [
  { id: 'favor', label: 'Me deben más', receivable: 10000, payable: 6000, obligations: 4000 },
  { id: 'contra', label: 'Debo más', receivable: 6000, payable: 10000, obligations: 4000 },
  { id: 'equilibrado', label: 'Balance cero con pendientes', receivable: 10000, payable: 10000, obligations: 4000 },
  { id: 'saldado', label: 'Sin pendientes', receivable: 0, payable: 0, obligations: 0 },
] as const;
export type PreviewScenario = (typeof previewScenarios)[number]['id'];

import { formatMoney } from '@/domain/format';
export { formatMoney };

export function createGeneralPreview(scenario?: PreviewScenario) {
  // Las variantes solo se usan en revision_paletas. Principal usa el ejemplo compartido.
  const variant = previewScenarios.find((item) => item.id === scenario);
  const groups = sampleGroups.map((group) => {
    if (!variant || group.kind !== 'account') return group;
    const pending = group.obligation ? variant.obligations
      : group.direction === 'receivable' ? variant.receivable : variant.payable;
    const total = pending + accountTotals(group).closed;
    return { ...group, movements: group.movements.map((movement) => movement.kind === 'cargo'
      ? { ...movement, amount: total, detail: 'Pendiente inicial del escenario de revisión de paletas.' } : movement) };
  });
  const movements = allMovements(groups);
  const { initial, received: income, paid: expenses, current } = cashTotals(movements);
  function sumAccounts(accounts: SampleAccount[]) {
    return accounts.reduce((sum, account) => {
      const totals = accountTotals(account);
      return { total: sum.total + totals.total, closed: sum.closed + totals.closed,
        pending: sum.pending + totals.pending, settled: sum.settled + totals.settled, forgiven: sum.forgiven + totals.forgiven };
    }, { total: 0, closed: 0, pending: 0, settled: 0, forgiven: 0 });
  }
  const accounts = groups.filter((group) => group.kind === 'account');
  // La obligación se clasifica por su naturaleza, no por el nombre o ruta de la carpeta.
  const obligation = sumAccounts(accounts.filter((account) => account.obligation));
  const toReceive = sumAccounts(accounts.filter((account) => !account.obligation && account.direction === 'receivable'));
  const toPay = sumAccounts(accounts.filter((account) => !account.obligation && account.direction === 'payable'));
  const obligations = obligation.pending;
  const receivable = toReceive.pending;
  const payable = toPay.pending;
  const currentDetail: PreviewDetail = { label: 'Actual', amount: current, tone: 'neutral' };
  const obligationDetail: PreviewDetail = { label: 'Obligaciones pendientes', amount: -obligations, tone: 'payable' };
  const payableDetail: PreviewDetail = { label: 'Otros pagos pendientes', amount: -payable, tone: 'payable' };
  const receivableDetail: PreviewDetail = { label: 'Por cobrar', amount: receivable, tone: 'receivable' };

  const moneyModes: PreviewMode[] = [
    { id: 'actual', label: 'Actual', amount: current, caption: 'Disponible', tone: 'neutral', details: [
      { label: 'Saldo inicial', amount: initial, tone: 'neutral' },
      { label: 'Dinero recibido', amount: income, tone: 'closed' },
      { label: 'Dinero pagado', amount: -expenses, tone: 'closed' },
    ] },
    { id: 'obligaciones', label: 'Después de obligaciones', amount: current - obligations, caption: 'Estimado', tone: 'neutral', details: [currentDetail, obligationDetail] },
    { id: 'cobrar', label: 'Si me pagan todo', amount: current + receivable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, receivableDetail] },
    { id: 'pagar', label: 'Si pago todo', amount: current - obligations - payable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, obligationDetail, payableDetail] },
    { id: 'todo', label: 'Si cobro y pago todo', amount: current + receivable - obligations - payable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, receivableDetail, obligationDetail, payableDetail] },
  ];

  const obligationDetails: PreviewDetail[] = [
    { label: 'Total registrado', amount: obligation.total, tone: obligations > 0 ? 'payable' : 'closed' },
    { label: 'Cerrado', amount: obligation.closed, tone: 'closed' },
    { label: 'Pagado', amount: obligation.settled, tone: 'closed' },
    { label: 'Condonado · Sin mover dinero', amount: obligation.forgiven, tone: 'closed' },
    { label: 'Pendiente · Por pagar', amount: obligations, tone: 'payable' },
  ];
  const obligationModes: PreviewMode[] = [
    { id: 'pendiente', label: 'Pendiente', amount: obligations, caption: obligations === 0 ? 'Sin pendientes' : 'Por pagar', tone: 'payable', details: obligationDetails },
    { id: 'cerrado', label: 'Cerrado', amount: obligation.closed, caption: 'Parte saldada', tone: 'closed', details: obligationDetails },
    { id: 'total', label: 'Total', amount: obligation.total, caption: obligations === 0 ? 'Todo cerrado' : 'Obligaciones registradas', tone: obligations > 0 ? 'payable' : 'closed', details: obligationDetails },
  ];

  const balance = receivable - payable;
  let balanceCaption = 'Balance cero · Hay pendientes';
  if (balance > 0) balanceCaption = 'A favor';
  if (balance < 0) balanceCaption = 'En contra';
  if (receivable === 0 && payable === 0) balanceCaption = 'Sin pendientes';

  const thirdPartyModes: PreviewMode[] = [
    { id: 'balance', label: 'Balance pendiente', amount: balance, caption: balanceCaption, tone: 'balance', details: [receivableDetail, payableDetail] },
    { id: 'cobrar', label: 'Por cobrar · Pendiente', amount: receivable, caption: receivable === 0 ? 'Sin pendientes por cobrar' : 'Por cobrar', tone: 'receivable', details: [{ label: 'Pendiente por cobrar', amount: receivable, tone: 'receivable' }] },
    { id: 'cobrado', label: 'Por cobrar · Cerrado', amount: toReceive.closed, caption: 'Parte saldada', tone: 'closed', details: [
      { label: 'Cobrado', amount: toReceive.settled, tone: 'closed' },
      { label: 'Condonado · Sin mover dinero', amount: toReceive.forgiven, tone: 'closed' },
    ] },
    { id: 'pagar', label: 'Por pagar · Pendiente', amount: payable, caption: payable === 0 ? 'Sin pendientes por pagar' : 'Por pagar', tone: 'payable', details: [{ label: 'Otros pagos pendientes', amount: payable, tone: 'payable' }] },
    { id: 'pagado', label: 'Por pagar · Cerrado', amount: toPay.closed, caption: 'Parte saldada', tone: 'closed', details: [
      { label: 'Pagado', amount: toPay.settled, tone: 'closed' },
      { label: 'Condonado · Sin mover dinero', amount: toPay.forgiven, tone: 'closed' },
    ] },
  ];

  const previewHistory = movements.map((movement) => {
    const origin = groups.find((group) => group.id === movement.locationId)!;
    const zone = origin.kind === 'account' ? origin.obligation ? 'obligaciones' : 'terceros' : 'dinero';
    return { ...movement, zone, detail: movementStatus(movement) };
  });
  return { moneyModes, obligationModes, thirdPartyModes, previewHistory };
}

export const { moneyModes, obligationModes, thirdPartyModes, previewHistory } = createGeneralPreview();
