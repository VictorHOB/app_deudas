import Storage from 'expo-sqlite/kv-store';

/** Fecha de la última copia exportada fuera de la app (Android/iOS): almacén clave-valor de expo-sqlite. */
export const readBackupStamp = () => Storage.getItem('last-backup');
export const writeBackupStamp = (value: string) => Storage.setItem('last-backup', value);
