import type { Debt, Direction, FinanceState, Operation, OperationKind, Origin, Person, Revision, Source } from '@/domain/finance';

import { getDatabase } from './database';
import type { Write } from './transition';

type DebtRow = { id: string; person_id: string | null; title: string; direction: Direction; mandatory: number; due_date: string | null; created_at: string };
type OperationRow = {
  id: string; command_id: string; debt_id: string | null; person_id: string | null; kind: OperationKind;
  title: string; detail: string; amount: number; cash: number; effective_date: string; recorded_at: string;
  origin: Origin | null; voided_at: string | null; void_reason: string | null; source_id: string | null; purpose: 'adjust' | null;
};
type SourceRow = { id: string; name: string; main: number; created_at: string };
type RevisionRow = { operation_id: string; before_amount: number; after_amount: number; title: string; detail: string; recorded_at: string };

/** Lee todo el historial. Un error se propaga: nunca se presenta como base vacía. */
export async function loadFinanceState(): Promise<FinanceState> {
  const database = await getDatabase();
  const [people, debtRows, operationRows, revisionRows, commands, sourceRows] = await Promise.all([
    database.getAllAsync<Person>('SELECT id, name, detail FROM people ORDER BY name COLLATE NOCASE, id;'),
    database.getAllAsync<DebtRow>('SELECT * FROM debts ORDER BY created_at, id;'),
    database.getAllAsync<OperationRow>('SELECT * FROM operations ORDER BY recorded_at, id;'),
    database.getAllAsync<RevisionRow>('SELECT * FROM operation_revisions ORDER BY id;'),
    database.getAllAsync<{ id: string }>('SELECT id FROM applied_commands;'),
    database.getAllAsync<SourceRow>('SELECT * FROM sources ORDER BY main DESC, created_at, id;'),
  ]);

  const revisions = new Map<string, Revision[]>();
  for (const row of revisionRows) {
    const list = revisions.get(row.operation_id) ?? [];
    list.push({ before: row.before_amount, after: row.after_amount, title: row.title, detail: row.detail, recordedAt: row.recorded_at });
    revisions.set(row.operation_id, list);
  }

  const debts: Debt[] = debtRows.map(row => ({
    id: row.id, personId: row.person_id ?? undefined, title: row.title, direction: row.direction,
    mandatory: row.mandatory === 1, dueDate: row.due_date ?? undefined, createdAt: row.created_at,
  }));

  const operations: Operation[] = operationRows.map(row => ({
    id: row.id, commandId: row.command_id, debtId: row.debt_id ?? undefined, personId: row.person_id ?? undefined,
    kind: row.kind, title: row.title, detail: row.detail, amount: row.amount, cash: row.cash,
    effectiveDate: row.effective_date, recordedAt: row.recorded_at, origin: row.origin ?? undefined,
    revisions: revisions.get(row.id),
    voided: row.voided_at && row.void_reason !== null ? { at: row.voided_at, reason: row.void_reason } : undefined,
    sourceId: row.source_id ?? undefined,
    purpose: row.purpose ?? undefined,
  }));
  const sources: Source[] = sourceRows.map(row => ({ id: row.id, name: row.name, main: row.main === 1, createdAt: row.created_at }));

  return { people, debts, operations, applied: commands.map(row => row.id), sources };
}

/** Aplica todas las escrituras de un comando en una sola transacción: o se guarda todo o nada. */
export async function persistWrites(writes: Write[]): Promise<void> {
  if (writes.length === 0) return;
  const database = await getDatabase();

  await database.withTransactionAsync(async () => {
    for (const write of writes) {
      switch (write.type) {
        case 'person':
          await database.runAsync('INSERT INTO people (id, name, detail) VALUES (?, ?, ?);',
            write.person.id, write.person.name, write.person.detail);
          break;
        case 'personUpdate':
          await expectOne(database.runAsync('UPDATE people SET name = ?, detail = ? WHERE id = ?;', write.person.name, write.person.detail, write.person.id), write.person.id);
          break;
        case 'debt': {
          const debt = write.debt;
          await database.runAsync(
            'INSERT INTO debts (id, person_id, title, direction, mandatory, due_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?);',
            debt.id, debt.personId ?? null, debt.title, debt.direction, debt.mandatory ? 1 : 0, debt.dueDate ?? null, debt.createdAt);
          break;
        }
        case 'debtMandatory':
          await expectOne(database.runAsync('UPDATE debts SET mandatory = ? WHERE id = ?;', write.mandatory ? 1 : 0, write.id), write.id);
          break;
        case 'operation': {
          const op = write.operation;
          await database.runAsync(
            `INSERT INTO operations (id, command_id, debt_id, person_id, kind, title, detail, amount, cash, effective_date, recorded_at, origin, source_id, purpose)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            op.id, op.commandId, op.debtId ?? null, op.debtId ? null : op.personId ?? null, op.kind, op.title, op.detail,
            op.amount, op.cash, op.effectiveDate, op.recordedAt, op.origin ?? null, op.sourceId ?? null, op.purpose ?? null);
          break;
        }
        case 'debtEdit':
          await expectOne(database.runAsync('UPDATE debts SET title = ?, due_date = ? WHERE id = ?;', write.title, write.dueDate ?? null, write.id), write.id);
          break;
        case 'operationEdit':
          await expectOne(database.runAsync('UPDATE operations SET title = ?, detail = ?, effective_date = ? WHERE id = ? AND voided_at IS NULL;',
            write.title, write.detail, write.effectiveDate, write.id), write.id);
          break;
        case 'operationAmount':
          await expectOne(database.runAsync('UPDATE operations SET amount = ?, cash = ? WHERE id = ? AND voided_at IS NULL;',
            write.amount, write.cash, write.id), write.id);
          break;
        case 'revision':
          await database.runAsync(
            'INSERT INTO operation_revisions (operation_id, before_amount, after_amount, title, detail, recorded_at) VALUES (?, ?, ?, ?, ?, ?);',
            write.operationId, write.revision.before, write.revision.after, write.revision.title, write.revision.detail, write.revision.recordedAt);
          break;
        case 'void':
          await expectOne(database.runAsync('UPDATE operations SET voided_at = ?, void_reason = ? WHERE id = ? AND voided_at IS NULL;',
            write.voided.at, write.voided.reason, write.id), write.id);
          break;
        case 'deleteOperation':
          await database.runAsync('DELETE FROM operation_revisions WHERE operation_id = ?;', write.id);
          await expectOne(database.runAsync('DELETE FROM operations WHERE id = ? AND voided_at IS NOT NULL;', write.id), write.id);
          break;
        case 'deleteDebt':
          await expectOne(database.runAsync('DELETE FROM debts WHERE id = ? AND NOT EXISTS (SELECT 1 FROM operations WHERE debt_id = ?);',
            write.id, write.id), write.id);
          break;
        case 'source':
          await database.runAsync('INSERT INTO sources (id, name, main, created_at) VALUES (?, ?, ?, ?);',
            write.source.id, write.source.name, write.source.main ? 1 : 0, write.source.createdAt);
          break;
        case 'sourceName':
          await expectOne(database.runAsync('UPDATE sources SET name = ? WHERE id = ?;', write.name, write.id), write.id);
          break;
        case 'deleteSource':
          await expectOne(database.runAsync('DELETE FROM sources WHERE id = ? AND main = 0 AND NOT EXISTS (SELECT 1 FROM operations WHERE source_id = ?);',
            write.id, write.id), write.id);
          break;
        case 'command':
          await database.runAsync('INSERT INTO applied_commands (id, type, applied_at) VALUES (?, ?, ?);',
            write.id, write.actionType, write.appliedAt);
          break;
      }
    }
  });
}

async function expectOne(result: Promise<{ changes: number }>, id: string) {
  const { changes } = await result;
  if (changes !== 1) throw new Error(`No se pudo actualizar el registro ${id}. Recarga la app.`);
}

/**
 * Restaura una copia: borra todo y escribe el estado del archivo en UNA transacción.
 * Si algo falla, SQLite revierte y los datos anteriores quedan intactos.
 */
export async function restoreAll(state: FinanceState): Promise<void> {
  const database = await getDatabase();
  await database.withTransactionAsync(async () => {
    await database.execAsync(`DELETE FROM applied_commands; DELETE FROM operation_revisions; DELETE FROM operations; DELETE FROM debts; DELETE FROM people; DELETE FROM sources;`);
    for (const source of state.sources)
      await database.runAsync('INSERT INTO sources (id, name, main, created_at) VALUES (?, ?, ?, ?);', source.id, source.name, source.main ? 1 : 0, source.createdAt);
    for (const person of state.people)
      await database.runAsync('INSERT INTO people (id, name, detail) VALUES (?, ?, ?);', person.id, person.name, person.detail);
    for (const debt of state.debts)
      await database.runAsync('INSERT INTO debts (id, person_id, title, direction, mandatory, due_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?);',
        debt.id, debt.personId ?? null, debt.title, debt.direction, debt.mandatory ? 1 : 0, debt.dueDate ?? null, debt.createdAt);
    for (const op of state.operations) {
      await database.runAsync(
        `INSERT INTO operations (id, command_id, debt_id, person_id, kind, title, detail, amount, cash, effective_date, recorded_at, origin, voided_at, void_reason, source_id, purpose)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        op.id, op.commandId, op.debtId ?? null, op.debtId ? null : op.personId ?? null, op.kind, op.title, op.detail, op.amount, op.cash,
        op.effectiveDate, op.recordedAt, op.origin ?? null, op.voided?.at ?? null, op.voided?.reason ?? null, op.sourceId ?? null, op.purpose ?? null);
      for (const revision of op.revisions ?? [])
        await database.runAsync('INSERT INTO operation_revisions (operation_id, before_amount, after_amount, title, detail, recorded_at) VALUES (?, ?, ?, ?, ?, ?);',
          op.id, revision.before, revision.after, revision.title, revision.detail, revision.recordedAt);
    }
    const restoredAt = new Date().toISOString();
    for (const id of state.applied)
      await database.runAsync('INSERT INTO applied_commands (id, type, applied_at) VALUES (?, ?, ?);', id, 'restored', restoredAt);
  });
}
