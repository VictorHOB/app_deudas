import { useColorScheme } from '@/hooks/use-color-scheme';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';


import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AppThemeProvider } from '@/contexts/app-theme';
import { StatusBar } from 'expo-status-bar';
import { FinanceSessionProvider } from '@/contexts/finance-session';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  return <AppThemeProvider><FinanceSessionProvider><ThemedTabs /></FinanceSessionProvider></AppThemeProvider>;
}

function ThemedTabs() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
