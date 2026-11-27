import { createContext, useContext, useEffect, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { readThemePreference, writeThemePreference } from './theme-storage';

type Scheme = 'light' | 'dark';
export type ThemePreference = 'system' | Scheme;
type ThemeValue = {
  /** Esquema efectivo que pinta toda la app. */
  scheme: Scheme;
  /** Lo que eligió el usuario: seguir al sistema o fijar claro/oscuro. */
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
  /** Compatibilidad: fija claro u oscuro. */
  setScheme: (scheme: Scheme) => void;
};
const AppThemeContext = createContext<ThemeValue | null>(null);
const subscribeToHydration = () => () => {};

// El servidor y la primera pasada del navegador deben usar el mismo resultado.
export function useHasHydrated() {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
}

/**
 * Un único tema para toda la app (todas las pestañas y pantallas leen este contexto)
 * y guardado en el dispositivo, para que se mantenga al cerrar y volver a abrir.
 */
export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const hydrated = useHasHydrated();

  useEffect(() => {
    let active = true;
    readThemePreference()
      .then(saved => { if (active && (saved === 'light' || saved === 'dark' || saved === 'system')) setPreferenceState(saved); })
      .catch(() => undefined); // Sin preferencia guardada: se sigue al sistema.
    return () => { active = false; };
  }, []);

  function setPreference(next: ThemePreference) {
    setPreferenceState(next);
    writeThemePreference(next).catch(() => undefined);
  }

  const scheme: Scheme = preference === 'system' ? (hydrated && system === 'dark' ? 'dark' : 'light') : preference;
  return <AppThemeContext.Provider value={{ scheme, preference, setPreference, setScheme: setPreference }}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const theme = useContext(AppThemeContext);
  if (!theme) throw new Error('El tema requiere AppThemeProvider.');
  return theme;
}
