import { createContext, useContext, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

type Scheme = 'light' | 'dark';
const AppThemeContext = createContext<{ scheme: Scheme; setScheme: (scheme: Scheme) => void } | null>(null);
const subscribeToHydration = () => () => {};

// El servidor y la primera pasada del navegador deben usar el mismo resultado.
export function useHasHydrated() {
  return useSyncExternalStore(subscribeToHydration, () => true, () => false);
}

export function AppThemeProvider({ children }: PropsWithChildren) {
  const system = useSystemColorScheme();
  const [override, setScheme] = useState<Scheme | null>(null);
  const hydrated = useHasHydrated();
  const scheme = override ?? (hydrated && system === 'dark' ? 'dark' : 'light');
  return <AppThemeContext.Provider value={{ scheme, setScheme }}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const theme = useContext(AppThemeContext);
  if (!theme) throw new Error('El tema requiere AppThemeProvider.');
  return theme;
}
