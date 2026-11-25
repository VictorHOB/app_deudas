import { Redirect } from 'expo-router';

// Compatibilidad con enlaces del prototipo anterior.
export default function PreviousNavigationScreen() {
  return <Redirect href="/personas" />;
}
