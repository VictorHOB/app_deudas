import { debtTotals, financeTotals, mainSource, MAIN_SOURCE_ID, type Debt, type FinanceState, type Operation, type OperationKind, type Person, type Revision, type Source } from '../domain/finance';

/**
 * Copia de seguridad completa en JSON. Pura (sin SQLite ni archivos): se prueba en Node.
 * Restaurar = reemplazar todos los datos por los del archivo, tras validarlo entero.
 */
export const BACKUP_APP = 'give-and-take';
export const BACKUP_FORMAT = 1;

export type BackupFile = {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  counts: { people: number; debts: number; operations: number };
  data: FinanceState;
};
export type BackupSummary = BackupFile['counts'] & { exportedAt: string; current: number; receivable: number; payable: number };

export function createBackup(state: FinanceState, schemaVersion: number, exportedAt = new Date().toISOString()): BackupFile {
  return {
    app: BACKUP_APP, format: BACKUP_FORMAT, schemaVersion, exportedAt,
    counts: { people: state.people.length, debts: state.debts.length, operations: state.operations.length },
    data: state,
  };
}

export function backupFileName(prefix = 'give-and-take', date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${prefix}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

function invalid(message: string): never {
  throw new Error(`El archivo no es una copia válida: ${message}`);
}
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, field: string, required = true): string => {
  if (typeof value !== 'string' || (required && !value.trim())) invalid(`falta «${field}».`);
  return value;
};
const optionalText = (value: unknown, field: string) => (value === undefined || value === null ? undefined : text(value, field));
const cents = (value: unknown, field: string, positive: boolean) => {
  if (!Number.isSafeInteger(value) || (positive && (value as number) <= 0)) invalid(`importe inválido en «${field}».`);
  return value as number;
};
const kinds: OperationKind[] = ['initial', 'income', 'expense', 'opening', 'increase', 'settle', 'forgive'];

/** Lee y valida una copia. Si algo no cuadra, lanza un error y no devuelve nada a medias. */
export function parseBackup(raw: string, maxSchemaVersion: number): { state: FinanceState; summary: BackupSummary } {
  let json: unknown;
  try { json = JSON.parse(raw); } catch { invalid('no es un JSON legible.'); }
  if (!isObject(json) || json.app !== BACKUP_APP) invalid('no es una copia de Give and Take.');
  if (json.format !== BACKUP_FORMAT) invalid(`formato ${String(json.format)} no reconocido.`);
  if (!Number.isInteger(json.schemaVersion) || (json.schemaVersion as number) > maxSchemaVersion)
    invalid('se creó con una versión más reciente de la app. Actualiza la app antes de importarla.');
  const data = json.data;
  if (!isObject(data) || !Array.isArray(data.people) || !Array.isArray(data.debts) || !Array.isArray(data.operations) || !Array.isArray(data.applied))
    invalid('faltan las listas de datos.');

  const people: Person[] = data.people.map((item, index) => {
    if (!isObject(item)) invalid(`persona ${index + 1}.`);
    return { id: text(item.id, 'id de persona'), name: text(item.name, 'nombre de persona'), detail: text(item.detail ?? '', 'detalle', false) };
  });
  // Copias anteriores a las fuentes (esquema 1–2): solo existe la principal.
  const sources: Source[] = Array.isArray(data.sources) ? data.sources.map((item, index) => {
    if (!isObject(item)) invalid(`fuente ${index + 1}.`);
    return { id: text(item.id, 'id de fuente'), name: text(item.name, 'nombre de fuente'), main: item.main === true, createdAt: text(item.createdAt, 'fecha de la fuente') };
  }) : [mainSource()];
  const sourceIds = new Set(sources.map(item => item.id));
  if (sourceIds.size !== sources.length) invalid('hay fuentes con el mismo ID.');
  const main = sources.filter(item => item.main);
  if (main.length !== 1 || main[0].id !== MAIN_SOURCE_ID) invalid('falta la fuente principal.');

  const personIds = new Set(people.map(item => item.id));
  if (personIds.size !== people.length) invalid('hay personas con el mismo ID.');

  const debts: Debt[] = data.debts.map((item, index) => {
    if (!isObject(item)) invalid(`deuda ${index + 1}.`);
    if (item.direction !== 'receivable' && item.direction !== 'payable') invalid(`sentido de la deuda ${index + 1}.`);
    const personId = optionalText(item.personId, 'persona de la deuda');
    if (personId && !personIds.has(personId)) invalid(`la deuda «${String(item.title)}» apunta a una persona inexistente.`);
    return { id: text(item.id, 'id de deuda'), personId, title: text(item.title, 'título de deuda'), direction: item.direction,
      mandatory: item.mandatory === true, dueDate: optionalText(item.dueDate, 'vencimiento'), createdAt: text(item.createdAt, 'fecha de creación') };
  });
  const debtIds = new Set(debts.map(item => item.id));
  if (debtIds.size !== debts.length) invalid('hay deudas con el mismo ID.');

  const operations: Operation[] = data.operations.map((item, index) => {
    if (!isObject(item)) invalid(`movimiento ${index + 1}.`);
    const kind = item.kind as OperationKind;
    if (!kinds.includes(kind)) invalid(`tipo del movimiento ${index + 1}.`);
    const debtId = optionalText(item.debtId, 'deuda del movimiento');
    const direct = kind === 'initial' || kind === 'income' || kind === 'expense';
    if (direct === !!debtId) invalid(`el movimiento «${String(item.title)}» no concuerda con su deuda.`);
    if (debtId && !debtIds.has(debtId)) invalid(`el movimiento «${String(item.title)}» apunta a una deuda inexistente.`);
    const personId = optionalText(item.personId, 'persona del movimiento');
    if (personId && !personIds.has(personId)) invalid(`el movimiento «${String(item.title)}» apunta a una persona inexistente.`);
    const revisions: Revision[] | undefined = Array.isArray(item.revisions) ? item.revisions.map(revision => {
      if (!isObject(revision)) invalid('corrección ilegible.');
      return { before: cents(revision.before, 'corrección', true), after: cents(revision.after, 'corrección', true),
        title: text(revision.title, 'motivo de corrección'), detail: text(revision.detail, 'detalle de corrección', false), recordedAt: text(revision.recordedAt, 'fecha de corrección') };
    }) : undefined;
    const voided = isObject(item.voided) ? { at: text(item.voided.at, 'fecha de anulación'), reason: text(item.voided.reason, 'motivo de anulación') } : undefined;
    const sourceId = optionalText(item.sourceId, 'fuente del movimiento');
    if (sourceId && !sourceIds.has(sourceId)) invalid(`el movimiento «${String(item.title)}» apunta a una fuente inexistente.`);
    const origin = item.origin === 'previous' || item.origin === 'money' || item.origin === 'credit' ? item.origin : undefined;
    if (item.purpose !== undefined && item.purpose !== null && item.purpose !== 'adjust') invalid(`propósito del movimiento ${index + 1}.`);
    const purpose = item.purpose === 'adjust' ? 'adjust' as const : undefined;
    if (purpose && !(kind === 'income' || kind === 'expense')) invalid(`el movimiento «${String(item.title)}» no puede ser una actualización de saldo.`);
    return { id: text(item.id, 'id de movimiento'), commandId: text(item.commandId, 'comando'), debtId, personId: debtId ? undefined : personId, kind,
      title: text(item.title, 'título'), detail: text(item.detail ?? '', 'detalle', false), amount: cents(item.amount, 'importe', true), cash: cents(item.cash, 'efecto en dinero', false),
      effectiveDate: text(item.effectiveDate, 'fecha'), recordedAt: text(item.recordedAt, 'fecha de registro'), origin, revisions: revisions?.length ? revisions : undefined, voided, sourceId, purpose };
  });
  // Copias anteriores al esquema 4: las actualizaciones de saldo se reconocían solo por su título.
  if ((json.schemaVersion as number) < 4) {
    const parts = new Map<string, number>();
    operations.forEach(op => parts.set(op.commandId, (parts.get(op.commandId) ?? 0) + 1));
    operations.forEach(op => {
      if (!op.debtId && !op.personId && (op.kind === 'income' || op.kind === 'expense') && op.title.startsWith('Actualización de saldo a ') && parts.get(op.commandId) === 1) op.purpose = 'adjust';
    });
  }
  if (new Set(operations.map(item => item.id)).size !== operations.length) invalid('hay movimientos con el mismo ID.');
  const applied = data.applied.map(item => text(item, 'comando aplicado'));

  const state: FinanceState = { people, debts, operations, applied: [...new Set(applied)], sources };
  for (const debt of debts) {
    const totals = debtTotals(state, debt.id);
    if (totals.pending < 0) invalid(`la deuda «${debt.title}» tiene más pagado que reconocido.`);
  }
  const totals = financeTotals(state);
  if (!Object.values(totals).every(Number.isSafeInteger)) invalid('los totales superan el límite numérico.');
  return { state, summary: { people: people.length, debts: debts.length, operations: operations.length, exportedAt: text(json.exportedAt, 'fecha de exportación'),
    current: totals.current, receivable: totals.receivable, payable: totals.payable } };
}
