import { accountTotals, allMovements, cashTotals, sampleGroups, type SampleAccount } from './finance-preview';
import { groupPath, locatedMovements } from './group-layout-preview';

export const reviewLocations = [
  { id: 'root', label: 'Todas las ubicaciones' },
  { id: 'amigos', label: 'Amigos' },
  { id: 'tom', label: 'Amigos / Tom' },
  { id: 'prestamo-tom', label: 'Tom / Préstamo' },
  { id: 'luz', label: 'Servicios / Luz' },
  { id: 'dinero', label: 'Mi dinero' },
] as const;

export function reviewAccountName(account: SampleAccount) {
  return groupPath(account.id).slice(2).map(group => group.name).join(' / ');
}

/** Historial y saldos son proyecciones distintas del mismo ejemplo, nunca registros nuevos. */
export function movementReview(locationId: string, includeChildren: boolean) {
  const events = locatedMovements(locationId, includeChildren);
  const accounts = sampleGroups.filter((group): group is SampleAccount => group.kind === 'account'
    && (group.id === locationId || (includeChildren && groupPath(group.id).some(parent => parent.id === locationId))))
    .map(account => ({ account, ...accountTotals(account) }));
  const pending = accounts.filter(row => row.pending > 0);
  // Una operación realizada también puede ser el saldo inicial; cerrado no implica pagado.
  const closed = events.filter(event => event.kind === 'saldo-inicial' || event.kind === 'pago'
    || event.kind === 'condonacion' || event.cashChange !== 0);
  return {
    events, accounts, pending, closed,
    payable: pending.filter(row => row.account.direction === 'payable'),
    receivable: pending.filter(row => row.account.direction === 'receivable'),
    // El filtro de consulta nunca cambia el dinero disponible global.
    available: cashTotals(allMovements()).current,
  };
}

export type ReviewAccountRow = ReturnType<typeof movementReview>['accounts'][number];
