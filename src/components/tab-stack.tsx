import { Stack, useNavigation, useRoute } from 'expo-router';
import { useEffect } from 'react';

/**
 * Pila de una pestaña (universo). Regla 2.3b: no se recuerda la última ficha abierta.
 * Al salir de la pestaña, su pila vuelve a la pantalla inicial; así, al volver, se entra siempre
 * por su raíz (y ScreenFrame la sube arriba). Se hace al salir y no al entrar, para que no se vea
 * un instante la ficha anterior.
 */
export function TabStack() {
  const navigation = useNavigation();
  const route = useRoute();
  useEffect(() => navigation.addListener('blur', () => {
    const tab = navigation.getState()?.routes.find(item => item.key === route.key);
    const stack = tab?.state;
    if (stack?.key && (stack.index ?? 0) > 0) navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key });
  }), [navigation, route.key]);
  return <Stack screenOptions={{ headerShown: false }} />;
}
