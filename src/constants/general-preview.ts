import type { FinancialTone } from './palettes';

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

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(cents === 0 ? 0 : cents / 100);
}

export function createGeneralPreview(scenario: PreviewScenario = 'favor') {
  const { receivable, payable, obligations } = previewScenarios.find((item) => item.id === scenario)!;
  const initial = 50000;
  const income = 5000;
  const obligationTotal = 10000;
  const obligationClosed = obligationTotal - obligations;
  const paidToThirdParties = 3000;
  const personalExpenses = 16000;
  const expenses = obligationClosed + paidToThirdParties + personalExpenses;
  const current = initial + income - expenses;
  const currentDetail: PreviewDetail = { label: 'Actual', amount: current, tone: 'neutral' };
  const obligationDetail: PreviewDetail = { label: 'Obligaciones pendientes', amount: -obligations, tone: 'payable' };
  const payableDetail: PreviewDetail = { label: 'Otros pagos pendientes', amount: -payable, tone: 'payable' };
  const receivableDetail: PreviewDetail = { label: 'Por cobrar', amount: receivable, tone: 'receivable' };

  const moneyModes: PreviewMode[] = [
    { id: 'actual', label: 'Actual', amount: current, caption: 'Disponible', tone: 'neutral', details: [
      { label: 'Saldo inicial', amount: initial, tone: 'neutral' },
      { label: 'Entradas recibidas · Cerrado', amount: income, tone: 'closed' },
      { label: 'Salidas realizadas · Cerrado', amount: -expenses, tone: 'closed' },
    ] },
    { id: 'obligaciones', label: 'Después de obligaciones', amount: current - obligations, caption: 'Estimado', tone: 'neutral', details: [currentDetail, obligationDetail] },
    { id: 'cobrar', label: 'Si me pagan todo', amount: current + receivable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, receivableDetail] },
    { id: 'pagar', label: 'Si pago todo', amount: current - obligations - payable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, obligationDetail, payableDetail] },
    { id: 'todo', label: 'Si cobro y pago todo', amount: current + receivable - obligations - payable, caption: 'Estimado', tone: 'neutral', details: [currentDetail, receivableDetail, obligationDetail, payableDetail] },
  ];

  const obligationDetails: PreviewDetail[] = [
    { label: 'Servicios registrados', amount: obligationTotal, tone: obligations > 0 ? 'payable' : 'closed' },
    { label: 'Cerrado · Pagado', amount: obligationClosed, tone: 'closed' },
    { label: 'Pendiente · Por pagar', amount: obligations, tone: 'payable' },
  ];
  const obligationModes: PreviewMode[] = [
    { id: 'pendiente', label: 'Pendiente', amount: obligations, caption: obligations === 0 ? 'Sin pendientes' : 'Por pagar', tone: 'payable', details: obligationDetails },
    { id: 'cerrado', label: 'Cerrado', amount: obligationClosed, caption: 'Pagado', tone: 'closed', details: obligationDetails },
    { id: 'total', label: 'Total', amount: obligationTotal, caption: obligations === 0 ? 'Todo pagado' : 'Obligaciones registradas', tone: obligations > 0 ? 'payable' : 'closed', details: obligationDetails },
  ];

  const balance = receivable - payable;
  let balanceCaption = 'Balance cero · Hay pendientes';
  if (balance > 0) balanceCaption = 'A favor';
  if (balance < 0) balanceCaption = 'En contra';
  if (receivable === 0 && payable === 0) balanceCaption = 'Sin pendientes';

  const thirdPartyModes: PreviewMode[] = [
    { id: 'balance', label: 'Balance pendiente', amount: balance, caption: balanceCaption, tone: 'balance', details: [receivableDetail, payableDetail] },
    { id: 'cobrar', label: 'Entradas pendientes', amount: receivable, caption: receivable === 0 ? 'Sin pendientes por cobrar' : 'Por cobrar', tone: 'receivable', details: [{ label: 'Tom · Préstamo pendiente', amount: receivable, tone: 'receivable' }] },
    { id: 'cobrado', label: 'Entradas cerradas', amount: income, caption: 'Cobrado', tone: 'closed', details: [{ label: 'Tom · Abono recibido', amount: income, tone: 'closed' }, { label: 'Condonado', amount: 0, tone: 'closed' }] },
    { id: 'pagar', label: 'Salidas pendientes', amount: payable, caption: payable === 0 ? 'Sin pendientes por pagar' : 'Por pagar', tone: 'payable', details: [{ label: 'Ana · Deuda pendiente', amount: payable, tone: 'payable' }] },
    { id: 'pagado', label: 'Salidas cerradas', amount: paidToThirdParties, caption: 'Pagado', tone: 'closed', details: [{ label: 'Ana · Abono realizado', amount: paidToThirdParties, tone: 'closed' }, { label: 'Otros cierres', amount: 0, tone: 'closed' }] },
  ];

  const previewHistory = [
    { id: 'tom', label: 'Tom · Abono recibido', detail: 'Terceros · Cerrado', amount: income, zone: 'terceros' },
    { id: 'luz', label: 'Servicios · Pago registrado', detail: 'Obligaciones · Cerrado', amount: -obligationClosed, zone: 'obligaciones' },
    { id: 'ana', label: 'Ana · Abono realizado', detail: 'Terceros · Cerrado', amount: -paidToThirdParties, zone: 'terceros' },
    { id: 'gastos', label: 'Gastos personales', detail: 'Mi dinero · Salidas realizadas', amount: -personalExpenses, zone: 'dinero' },
  ];
  return { moneyModes, obligationModes, thirdPartyModes, previewHistory };
}

export const { moneyModes, obligationModes, thirdPartyModes, previewHistory } = createGeneralPreview();
