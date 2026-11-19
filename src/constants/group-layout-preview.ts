export type SampleMovement = {
  id: string;
  label: string;
  date: string;
  amount: number;
  kind: 'cargo' | 'pago' | 'condonacion';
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
      { id: 'colegiatura', label: 'Entrega anterior', date: '2026-11-01', amount: 2000, kind: 'cargo', detail: 'Colegiatura. Ya estaba reflejado en el saldo inicial.', cashChange: 0 },
      { id: 'libros', label: 'Nueva entrega', date: '2026-11-08', amount: 2000, kind: 'cargo', detail: 'Libros. Dinero entregado a Tom en esa fecha.', cashChange: -2000 },
      { id: 'abono-tom', label: 'Cobro recibido', date: '2026-11-12', amount: 1000, kind: 'pago', detail: 'Abono de Tom al préstamo compartido.', cashChange: 1000 },
    ],
  },
  {
    id: 'comida', parentId: 'tom', kind: 'account', name: 'Comida', direction: 'receivable',
    movements: [
      { id: 'almuerzo', label: 'Cuenta anterior', date: '2026-11-03', amount: 1200, kind: 'cargo', detail: 'Almuerzo pagado por Tom después.', cashChange: 0 },
      { id: 'cobro-comida', label: 'Cobro recibido', date: '2026-11-04', amount: 1200, kind: 'pago', detail: 'Cuenta de comida completamente saldada.', cashChange: 1200 },
    ],
  },
  {
    id: 'temu-enero', parentId: 'tom', kind: 'account', name: 'TEMU Enero', direction: 'receivable',
    movements: [
      { id: 'producto-enero', label: 'Compra pendiente', date: '2026-01-15', amount: 4500, kind: 'cargo', detail: 'Productos del pedido de enero.', cashChange: 0 },
      { id: 'abono-enero', label: 'Cobro recibido', date: '2026-02-01', amount: 1500, kind: 'pago', detail: 'Primer abono del pedido de enero.', cashChange: 1500 },
    ],
  },
  {
    id: 'temu-navidad', parentId: 'tom', kind: 'account', name: 'TEMU Navidad', direction: 'receivable',
    movements: [
      { id: 'producto-navidad', label: 'Compra pendiente', date: '2026-11-16', amount: 8000, kind: 'cargo', detail: 'Pedido de Navidad. Se sigue por separado de enero.', cashChange: 0 },
    ],
  },
  {
    id: 'prestamo-ana', parentId: 'ana', kind: 'account', name: 'Préstamo', direction: 'payable',
    movements: [
      { id: 'prestamo-anterior', label: 'Deuda anterior', date: '2026-11-02', amount: 6000, kind: 'cargo', detail: 'Dinero recibido antes de empezar el registro.', cashChange: 0 },
      { id: 'pago-ana', label: 'Pago realizado', date: '2026-11-10', amount: 2000, kind: 'pago', detail: 'Abono entregado a Ana.', cashChange: -2000 },
    ],
  },
  {
    id: 'luz', parentId: 'servicios', kind: 'account', name: 'Luz noviembre', direction: 'payable', obligation: true,
    movements: [
      { id: 'factura', label: 'Factura registrada', date: '2026-11-05', amount: 10000, kind: 'cargo', detail: 'Servicio de luz del mes.', cashChange: 0 },
      { id: 'pago-luz', label: 'Pago realizado', date: '2026-11-15', amount: 7500, kind: 'pago', detail: 'Pago parcial de la factura.', cashChange: -7500 },
    ],
  },
];

// Registros directos ya cerrados, compartidos por todos los prototipos.
export const directSampleMovements = [
  { locationId: 'amigos', id: 'cena-amigos', label: 'Cena con amigos', date: '2026-11-17', amount: 800, kind: 'pago' as const, detail: 'Gasto registrado directamente en Amigos.', cashChange: -800 },
  { locationId: 'tom', id: 'cafe-tom', label: 'Café con Tom', date: '2026-11-18', amount: 500, kind: 'pago' as const, detail: 'Gasto registrado directamente en Tom.', cashChange: -500 },
];

export function locatedMovements(id: string, includeChildren: boolean) {
  const locations = new Set([id]);
  function visit(parent: string) {
    for (const child of groupChildren(parent)) {
      locations.add(child.id);
      visit(child.id);
    }
  }
  if (includeChildren) visit(id);
  return [
    ...directSampleMovements,
    ...sampleGroups.flatMap((group) => group.kind === 'account'
      ? group.movements.map((movement) => ({ ...movement, locationId: group.id })) : []),
  ].filter((movement) => locations.has(movement.locationId))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function sampleGroup(id: string): SampleGroup {
  return sampleGroups.find((group) => group.id === id)!;
}

export function groupChildren(id: string): SampleGroup[] {
  return sampleGroups.filter((group) => group.parentId === id);
}

export function groupPath(id: string): SampleGroup[] {
  const path: SampleGroup[] = [];
  let group: SampleGroup | undefined = sampleGroup(id);
  while (group) {
    path.unshift(group);
    group = group.parentId ? sampleGroup(group.parentId) : undefined;
  }
  return path;
}

export const MAX_GROUP_LEVELS = 3;

/** La cabecera seleccionada ya identifica el supertipo; la ruta muestra sus niveles internos. */
export function locationPath(id: string): SampleGroup[] {
  return groupPath(id).slice(2);
}

export function accountTotals(account: SampleAccount) {
  let total = 0;
  let closed = 0;
  for (const movement of account.movements) {
    if (movement.kind === 'cargo') total += movement.amount;
    else closed += movement.amount;
  }
  return { total, closed, pending: total - closed };
}

export function groupTotals(id: string): { receivable: number; payable: number } {
  const group = sampleGroup(id);
  if (group.kind === 'account') {
    const { pending } = accountTotals(group);
    return { receivable: group.direction === 'receivable' ? pending : 0, payable: group.direction === 'payable' ? pending : 0 };
  }
  return groupChildren(id).reduce((sum, child) => {
    const totals = groupTotals(child.id);
    return { receivable: sum.receivable + totals.receivable, payable: sum.payable + totals.payable };
  }, { receivable: 0, payable: 0 });
}
