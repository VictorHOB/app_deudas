import { Directory, File, Paths } from 'expo-file-system';

/**
 * Archivos de respaldo en Android/iOS (expo-file-system, SDK 58).
 * Siempre se guarda además una copia dentro de la app (carpeta «respaldos»).
 */
async function internalCopy(name: string, content: string) {
  const folder = new Directory(Paths.document, 'respaldos');
  if (!folder.exists) folder.create({ intermediates: true });
  const file = new File(folder, name);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  return file;
}

/** Guarda la copia en una carpeta elegida por el usuario. Devuelve una descripción de dónde quedó, o null si canceló. */
export async function saveBackupFile(name: string, content: string): Promise<string | null> {
  await internalCopy(name, content);
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return null; // Selector cancelado: queda la copia interna.
  }
  const file = folder.createFile(name.replace(/\.json$/, ''), 'application/json');
  await file.write(content);
  return `Copia guardada: ${name}`;
}

/** Copia automática antes de importar (solo dentro de la app). */
export async function keepSafetyCopy(name: string, content: string): Promise<void> {
  await internalCopy(name, content);
}

/** Permite elegir un archivo .json y devuelve su texto, o null si se canceló. */
export async function pickBackupFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/plain', '*/*'] });
  if (picked.canceled) return null;
  return picked.result.text();
}
