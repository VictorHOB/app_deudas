export type SelectTriggerRef = {
  readonly current: { focus: (options?: { preventScroll?: boolean }) => void } | null;
};

/** En nativo, la hoja del sistema administra el foco al cerrarse. */
export function useSelectFocus(_open: boolean, _trigger: SelectTriggerRef) { return undefined; }
