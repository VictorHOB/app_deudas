import { useColorScheme } from '@/hooks/use-color-scheme';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { Toast } from '@/components/finance-ui';
import { AppThemeProvider } from '@/contexts/app-theme';
import { FinanceSessionProvider, useFinanceSession } from '@/contexts/finance-session';

SplashScreen.preventAutoHideAsync();

// Web: la página está en español (sin esto queda lang="en": el lector de pantalla usa voz inglesa y el
// navegador ofrece traducir). Se pone al cargar para no depender de la plantilla HTML de la exportación.
if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = 'es-EC';

export default function RootLayout() {
  return <AppThemeProvider><FinanceSessionProvider><ThemedTabs /></FinanceSessionProvider></AppThemeProvider>;
}

function ThemedTabs() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <AppTabs />
      <GlobalToast />
    </ThemeProvider>
  );
}

/** Aviso temporal único, por encima de las pestañas: sobrevive al volver de un formulario. */
function GlobalToast() {
  const { notice, notify, undoCommand } = useFinanceSession();
  const hide = useCallback(() => notify(''), [notify]);
  const command = notice.undoCommand;
  const undo = useCallback(async () => {
    if (!command) return;
    const failure = await undoCommand(command);
    notify(failure ?? 'Registro deshecho.');
  }, [command, undoCommand, notify]);
  return <Toast message={notice.message} onHide={hide} onAction={command ? undo : undefined} />;
}
