import type { Person } from '@/domain/finance';

import { getDatabase } from './database';

export async function createPerson(person: Person): Promise<void> {
  const name = person.name.trim();

  if (!person.id.trim()) {
    throw new Error('La persona necesita un identificador.');
  }

  if (!name) {
    throw new Error('Escribe el nombre de la persona o empresa.');
  }

  const database = await getDatabase();

  await database.runAsync(
    'INSERT INTO people (id, name, detail) VALUES (?, ?, ?);',
    person.id,
    name,
    person.detail.trim()
  );
}

export async function getPeople(): Promise<Person[]> {
  const database = await getDatabase();

  return database.getAllAsync<Person>(
    'SELECT id, name, detail FROM people ORDER BY name COLLATE NOCASE, id;'
  );
}