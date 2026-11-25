import { useLayoutEffect, useRef } from 'react';
import type { SelectTriggerRef } from './use-select-focus';

/** Restituir el foco después del desmontaje, sin tareas pendientes que puedan robarlo. */
export function useSelectFocus(open: boolean, trigger: SelectTriggerRef) {
  const previousOpen = useRef(open);
  useLayoutEffect(() => {
    const dismissed = previousOpen.current && !open;
    previousOpen.current = open;
    if (!dismissed) return;
    const active = document.activeElement;
    // Si el formulario o un segundo selector ya recibió el foco, respetarlo.
    if (active && active !== document.body) return;
    if (document.querySelector('dialog[open]')) return;
    trigger.current?.focus({ preventScroll: true });
  }, [open, trigger]);
}
