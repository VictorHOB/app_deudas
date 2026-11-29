import { router, useSegments, type Href } from 'expo-router';

import { universePalette, type Universe } from '@/constants/palettes';
import { useColorScheme } from './use-color-scheme';

const titles: Record<Universe, string> = { home: 'Inicio', people: 'Personas', movements: 'Movimientos' };

/** Universo (pestaña) actual, su ruta base y su tono. Cada pestaña tiene su propia pila de fichas. */
export function useUniverse() {
  const segments = useSegments() as string[];
  const scheme = useColorScheme();
  const key: Universe = segments[0] === 'personas' ? 'people' : segments[0] === 'movimientos' ? 'movements' : 'home';
  const base = key === 'people' ? '/personas' : key === 'movements' ? '/movimientos' : '';
  const go = (path: string, params?: Record<string, string | undefined>) => {
    const clean = params && Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined)) as Record<string, string>;
    router.push((clean && Object.keys(clean).length ? { pathname: `${base}${path}`, params: clean } : `${base}${path}`) as Href);
  };
  return {
    key, base, title: titles[key], color: universePalette[scheme][key],
    // `from`: título de la pantalla actual, para que la ficha diga a dónde se vuelve.
    openPerson: (id: string, from?: string) => go(`/persona/${id}`, { from }),
    openDebt: (id: string, from?: string) => go(`/deuda/${id}`, { from }),
    openOperation: (id: string, from?: string) => go(`/movimiento/${id}`, { from }),
    openSource: (id: string, from?: string) => go(`/fuente/${id}`, { from }),
    openForm: (params: { kind: string; personId?: string; debtId?: string; operationId?: string; sourceId?: string }) => go('/registrar', params),
    openSettings: () => { if (!segments.includes('ajustes')) go('/ajustes'); },
  };
}
