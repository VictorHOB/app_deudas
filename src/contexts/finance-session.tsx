import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { loadFinanceState, persistWrites, restoreAll } from '@/data/finance-repository';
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
  /** Sustituye todos los datos por una copia ya validada. Devuelve el error o null. */
  restore: (next: FinanceState) => Promise<string | null>;
  /** Aviso temporal global (sobrevive al cambio de pantalla tras guardar). */
  notice: Notice;
  /** Muestra un aviso; con `undoCommand`, el aviso ofrece «Deshacer» para ese registro. */
  notify: (message: string, undoCommand?: string) => void;
  /** Deshace un registro recién hecho: lo anula y lo elimina definitivamente. */
  undoCommand: (commandId: string) => Promise<string | null>;
};
export type Notice = { message: string; undoCommand?: string };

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
  const [notice, setNotice] = useState<Notice>({ message: '' });
  const notify = useCallback((message: string, undo?: string) => setNotice({ message, undoCommand: undo }), []);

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

  async function undoCommand(commandId: string): Promise<string | null> {
    const target = current.current.operations.find(op => op.commandId === commandId && !op.voided);
    if (!target) return 'Ya no hay nada que deshacer.';
    const voided = await commit({ type: 'void', id: newId(), operationId: target.id, reason: 'Deshecho al registrar', recordedAt: new Date().toISOString() });
    if (voided) return voided;
    return commit({ type: 'purge', id: newId(), operationIds: [target.id] });
  }

  function restore(next: FinanceState): Promise<string | null> {
    if (loading || loadError) return Promise.resolve('La base de datos todavía no está disponible.');
    const run = async (): Promise<string | null> => {
      setSaving(true);
      try {
        await restoreAll(next);
        current.current = next;
        setState(next);
        return null;
      } catch (error) {
        return message(error, 'No se pudo restaurar. Tus datos anteriores siguen intactos.');
      } finally {
        setSaving(false);
      }
    };
    const result = queue.current.then(run, run);
    queue.current = result;
    return result;
  }

  return (
    <Session.Provider value={{ state, loading, loadError, saving, commit, restore, notice, undoCommand,
      notify }}>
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
