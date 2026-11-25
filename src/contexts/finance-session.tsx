import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { loadFinanceState, persistWrites } from '@/data/finance-repository';
import { planTransition } from '@/data/transition';
import {
  applyFinanceAction,
  newId,
  type FinanceAction,
  type FinanceState,
} from '@/domain/finance';

type SessionValue = {
  state: FinanceState;
  loading: boolean;
  loadError: string;
  saving: boolean;
  /** Valida, guarda en SQLite y solo entonces actualiza la vista. Devuelve el error o null. */
  commit: (action: FinanceAction) => Promise<string | null>;
};

const Session = createContext<SessionValue | null>(null);

/** ID de un intento. El formulario lo conserva para que un reintento no duplique el registro. */
export const sessionId = newId;

function emptyState(): FinanceState {
  return { people: [], debts: [], operations: [], applied: [] };
}

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export function FinanceSessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<FinanceState>(emptyState);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const current = useRef(state);
  // Cola: cada comando espera al anterior y se valida contra el estado ya guardado.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let active = true;

    loadFinanceState()
      .then(next => {
        if (!active) return;
        current.current = next;
        setState(next);
      })
      .catch(error => {
        if (active) setLoadError(message(error, 'No se pudieron cargar los datos.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function commit(action: FinanceAction): Promise<string | null> {
    if (loading || loadError) return Promise.resolve('La base de datos todavía no está disponible.');

    const run = async (): Promise<string | null> => {
      setSaving(true);
      try {
        const previous = current.current;
        const next = applyFinanceAction(previous, action);
        await persistWrites(planTransition(previous, next, action, new Date().toISOString()));
        current.current = next;
        setState(next);
        return null;
      } catch (error) {
        return message(error, 'No se pudo guardar. No se registró ningún cambio.');
      } finally {
        setSaving(false);
      }
    };

    const result = queue.current.then(run, run);
    queue.current = result;
    return result;
  }

  return (
    <Session.Provider value={{ state, loading, loadError, saving, commit }}>
      {children}
    </Session.Provider>
  );
}

export function useFinanceSession() {
  const value = useContext(Session);

  if (!value) {
    throw new Error('La vista requiere FinanceSessionProvider.');
  }

  return value;
}
