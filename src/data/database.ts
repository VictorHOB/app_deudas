import * as SQLite from 'expo-sqlite';

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = openDatabase().catch((error) => {
      databasePromise = undefined;
      throw error;
    });
  }

  return databasePromise;
}

async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const database = await SQLite.openDatabaseAsync('app-deudas.db');

  try {
    await initializeDatabase(database);
    return database;
  } catch (error) {
    await database.closeAsync().catch(() => undefined);
    throw error;
  }
}

/**
 * Migraciones numeradas. Nunca editar una ya publicada: añadir la siguiente.
 * Cada una se ejecuta en su propia transacción junto con el cambio de user_version.
 */
const migrations: string[] = [
  // 1 · Personas
  `CREATE TABLE people (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    detail TEXT NOT NULL DEFAULT ''
  );`,
  // 2 · Pendientes, movimientos, correcciones y comandos aplicados
  `CREATE TABLE debts (
    id TEXT PRIMARY KEY NOT NULL,
    person_id TEXT REFERENCES people(id) ON DELETE RESTRICT,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    direction TEXT NOT NULL CHECK (direction IN ('receivable', 'payable')),
    mandatory INTEGER NOT NULL DEFAULT 0 CHECK (mandatory IN (0, 1)),
    due_date TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE operations (
    id TEXT PRIMARY KEY NOT NULL,
    command_id TEXT NOT NULL,
    debt_id TEXT REFERENCES debts(id) ON DELETE RESTRICT,
    person_id TEXT REFERENCES people(id) ON DELETE RESTRICT,
    kind TEXT NOT NULL CHECK (kind IN ('initial', 'income', 'expense', 'opening', 'increase', 'settle', 'forgive')),
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    detail TEXT NOT NULL DEFAULT '',
    amount INTEGER NOT NULL CHECK (amount > 0),
    cash INTEGER NOT NULL,
    effective_date TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    origin TEXT CHECK (origin IS NULL OR origin IN ('previous', 'money', 'credit')),
    voided_at TEXT,
    void_reason TEXT,
    CHECK ((debt_id IS NULL) = (kind IN ('initial', 'income', 'expense'))),
    CHECK (debt_id IS NULL OR person_id IS NULL),
    CHECK ((voided_at IS NULL) = (void_reason IS NULL))
  );
  CREATE INDEX operations_by_debt ON operations(debt_id);
  CREATE INDEX operations_by_command ON operations(command_id);
  CREATE TABLE operation_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation_id TEXT NOT NULL REFERENCES operations(id) ON DELETE RESTRICT,
    before_amount INTEGER NOT NULL,
    after_amount INTEGER NOT NULL,
    title TEXT NOT NULL,
    detail TEXT NOT NULL,
    recorded_at TEXT NOT NULL
  );
  CREATE TABLE applied_commands (
    id TEXT PRIMARY KEY NOT NULL,
    type TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`,
  // 3 · Fuentes de financiamiento. Los movimientos sin fuente pertenecen a la principal.
  `CREATE TABLE sources (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    main INTEGER NOT NULL DEFAULT 0 CHECK (main IN (0, 1)),
    created_at TEXT NOT NULL
  );
  INSERT INTO sources (id, name, main, created_at) VALUES ('source-main', 'Principal', 1, '2026-11-29T00:00:00.000Z');
  ALTER TABLE operations ADD COLUMN source_id TEXT REFERENCES sources(id) ON DELETE RESTRICT;
  CREATE INDEX operations_by_source ON operations(source_id);`,
  // 4 · Actualización de saldo marcada: no cuenta como entrada ni salida. Las de 2.2 se reconocen por su título.
  `ALTER TABLE operations ADD COLUMN purpose TEXT CHECK (purpose IS NULL OR purpose = 'adjust');
  UPDATE operations SET purpose = 'adjust'
   WHERE debt_id IS NULL AND person_id IS NULL AND kind IN ('income', 'expense') AND substr(title, 1, 25) = 'Actualización de saldo a '
     AND (SELECT COUNT(*) FROM operations AS other WHERE other.command_id = operations.command_id) = 1;`,
];

/** Versión de esquema que esta app entiende (se guarda en cada copia de seguridad). */
export const SCHEMA_VERSION = migrations.length;

async function initializeDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync('PRAGMA foreign_keys = ON;');

  const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');

  if (!version) {
    throw new Error('No se pudo consultar la versión del esquema.');
  }

  if (version.user_version > migrations.length) {
    throw new Error('Esta base requiere una versión más reciente de la app.');
  }

  for (let index = version.user_version; index < migrations.length; index += 1) {
    await database.withTransactionAsync(async () => {
      await database.execAsync(migrations[index]);
      await database.execAsync(`PRAGMA user_version = ${index + 1};`);
    });
  }
}
