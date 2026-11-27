import { Stack } from 'expo-router';

// Cada pestaña tiene su propia pila: al cambiar de pestaña se conserva la ficha abierta;
// al volver a tocar la pestaña activa, la pila regresa a su pantalla inicial.
export default function TabStack() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
