import { useEffect, useSyncExternalStore } from 'react';

import { daysAgoText, daysSince } from '@/domain/format';
import { readBackupStamp, writeBackupStamp } from './backup-stamp-storage';

export { daysSince };
/** «hoy», «ayer», «hace N días» desde la última copia. */
export const backupAgo = (iso: string) => daysAgoText(daysSince(iso));

/**
 * Última copia (A2, 07/12): cuándo se exportó por última vez una copia **fuera** de la app (carpeta elegida o
 * descarga). Mientras no exista la copia en Google, es la única protección si se pierde el teléfono.
 * Es una preferencia del dispositivo: no va en la base ni en la copia.
 */
let stamp: string | null | undefined; // undefined = todavía no se leyó
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

export async function markBackupDone(at = new Date()) {
  stamp = at.toISOString();
  emit();
  await writeBackupStamp(stamp);
}


/** `undefined` mientras se lee; `null` si nunca se hizo una copia fuera de la app. */
export function useLastBackup(): string | null | undefined {
  useEffect(() => {
    if (stamp !== undefined) return;
    void readBackupStamp().then(value => { if (stamp === undefined) { stamp = value; emit(); } }).catch(() => { stamp = null; emit(); });
  }, []);
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => stamp, () => stamp);
}


/** Días sin copia a partir de los cuales Inicio muestra el aviso suave. */
export const BackupReminderDays = 7;
