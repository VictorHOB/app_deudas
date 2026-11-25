// Un único ejemplo en centavos para Principal y Categorías y cuentas.
// Son datos de demostración; todavía no representan persistencia ni formularios.
export type SampleMovement = {
  id: string;
  label: string;
  date: string;
  amount: number;
  kind: 'cargo' | 'pago' | 'condonacion' | 'saldo-inicial';
  detail: string;
  cashChange: number;
};

type SampleCategory = { id: string; parentId: string | null; kind: 'category'; name: string };
export type SampleAccount = {
  id: string;
  parentId: string;
  kind: 'account';
  name: string;
  direction: 'receivable' | 'payable';
  obligation?: boolean;
  movements: SampleMovement[];
};
export type SampleGroup = SampleCategory | SampleAccount;
export type LocatedMovement = SampleMovement & { locationId: string };

export const sampleGroups: SampleGroup[] = [
  { id: 'root', parentId: null, kind: 'category', name: 'Grupos' },
  { id: 'dinero', parentId: 'root', kind: 'category', name: 'Mi dinero' },
  { id: 'obligaciones', parentId: 'root', kind: 'category', name: 'Obligaciones' },
  { id: 'externos', parentId: 'root', kind: 'category', name: 'Por pagar y cobrar' },
  { id: 'servicios', parentId: 'obligaciones', kind: 'category', name: 'Servicios' },
  { id: 'amigos', parentId: 'externos', kind: 'category', name: 'Amigos' },
  { id: 'tom', parentId: 'amigos', kind: 'category', name: 'Tom' },
  { id: 'ana', parentId: 'amigos', kind: 'category', name: 'Ana' },
  {
    id: 'prestamo-tom', parentId: 'tom', kind: 'account', name: 'Préstamo', direction: 'receivable',
    movements: [
      { id: 'prestamo-tom-anterior', label: 'Préstamo anterior de Tom', date: '2026-11-01', amount: 10000, kind: 'cargo', detail: 'Tom ya debía $100 al comenzar. Registrar este pendiente no mueve Mi dinero.', cashChange: 0 },
      { id: 'cobro-tom', label: 'Cobro recibido de Tom', date: '2026-11-12', amount: 2500, kind: 'pago', detail: 'Se reciben $25 y se reduce el pendiente de Tom en $25.', cashChange: 2500 },
      { id: 'condonacion-tom', label: 'Condonación a Tom', date: '2026-11-13', amount: 1500, kind: 'condonacion', detail: 'Se perdonan $15. Se cierra esa parte de la deuda sin recibir dinero.', cashChange: 0 },
    ],
  },
  {
    id: 'prestamo-ana', parentId: 'ana', kind: 'account', name: 'Préstamo', direction: 'payable',
    movements: [
      { id: 'prestamo-ana-anterior', label: 'Deuda anterior con Ana', date: '2026-11-01', amount: 6000, kind: 'cargo', detail: 'Ya debías $60 a Ana. El dinero recibido anteriormente no vuelve a sumarse.', cashChange: 0 },
    ],
  },
  {
    id: 'luz', parentId: 'servicios', kind: 'account', name: 'Luz', direction: 'payable', obligation: true,
    movements: [
      { id: 'factura-luz', label: 'Factura de luz', date: '2026-11-01', amount: 4000, kind: 'cargo', detail: 'Obligación de $40. Anotarla no descuenta efectivo hasta pagarla.', cashChange: 0 },
      { id: 'pago-luz', label: 'Pago parcial de luz', date: '2026-11-11', amount: 1000, kind: 'pago', detail: 'Se entregan $10 y quedan $30 pendientes de la factura.', cashChange: -1000 },
    ],
  },
];

export const directSampleMovements: LocatedMovement[] = [
  { locationId: 'dinero', id: 'saldo-inicial', label: 'Saldo inicial', date: '2026-11-01', amount: 30000, kind: 'saldo-inicial', detail: 'Dinero disponible al comenzar: $300. Las deudas anteriores se anotan aparte.', cashChange: 30000 },
];

export function allMovements(groups: SampleGroup[] = sampleGroups, direct: LocatedMovement[] = directSampleMovements): LocatedMovement[] {
  return [
    ...direct,
    ...groups.flatMap((group) => group.kind === 'account'
      ? group.movements.map((movement) => ({ ...movement, locationId: group.id })) : []),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function accountTotals(account: SampleAccount) {
  let total = 0;
  let settled = 0;
  let forgiven = 0;
  for (const movement of account.movements) {
    if (movement.kind === 'cargo') total += movement.amount;
    if (movement.kind === 'pago') settled += movement.amount;
    if (movement.kind === 'condonacion') forgiven += movement.amount;
  }
  const closed = settled + forgiven;
  return { total, settled, forgiven, closed, pending: total - closed };
}

export function cashTotals(movements: SampleMovement[]) {
  const initial = movements.filter((movement) => movement.kind === 'saldo-inicial')
    .reduce((sum, movement) => sum + movement.cashChange, 0);
  const changes = movements.filter((movement) => movement.kind !== 'saldo-inicial');
  const received = changes.reduce((sum, movement) => sum + Math.max(0, movement.cashChange), 0);
  const paid = changes.reduce((sum, movement) => sum + Math.max(0, -movement.cashChange), 0);
  return { initial, received, paid, current: initial + received - paid };
}

export function movementStatus(movement: SampleMovement) {
  if (movement.kind === 'saldo-inicial') return 'Saldo inicial';
  if (movement.kind === 'cargo') return 'Deuda registrada';
  if (movement.kind === 'condonacion') return 'Condonado · Cerrado';
  return movement.cashChange > 0 ? 'Cobrado · Cerrado' : 'Pagado · Cerrado';
}
