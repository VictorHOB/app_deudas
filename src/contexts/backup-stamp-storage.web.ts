/** Fecha de la última copia en web: localStorage (como la preferencia de tema). */
export async function readBackupStamp(): Promise<string | null> {
  try { return window.localStorage.getItem('last-backup'); } catch { return null; }
}
export async function writeBackupStamp(value: string): Promise<void> {
  try { window.localStorage.setItem('last-backup', value); } catch { /* navegación privada: no se recuerda */ }
}
