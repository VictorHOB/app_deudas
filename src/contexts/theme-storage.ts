import Storage from 'expo-sqlite/kv-store';

/** Preferencia de tema en Android/iOS: almacén clave-valor de expo-sqlite (archivo propio). */
export const readThemePreference = () => Storage.getItem('theme-preference');
export const writeThemePreference = (value: string) => Storage.setItem('theme-preference', value);
