/**
 * Preferencia de tema en web: localStorage del navegador.
 * (kv-store de expo-sqlite usa transacciones exclusivas, no admitidas en web, y bloquea la base principal.)
 */
export async function readThemePreference(): Promise<string | null> {
  try { return window.localStorage.getItem('theme-preference'); } catch { return null; }
}
export async function writeThemePreference(value: string): Promise<void> {
  try { window.localStorage.setItem('theme-preference', value); } catch { /* navegación privada: no se recuerda */ }
}
