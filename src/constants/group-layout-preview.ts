import { accountTotals, allMovements, sampleGroups, type SampleGroup } from './finance-preview';

export { accountTotals, sampleGroups, type SampleGroup } from './finance-preview';

export function locatedMovements(id: string, includeChildren: boolean) {
  const locations = new Set([id]);
  function visit(parent: string) {
    for (const child of groupChildren(parent)) {
      locations.add(child.id);
      visit(child.id);
    }
  }
  if (includeChildren) visit(id);
  return allMovements().filter((movement) => locations.has(movement.locationId));
}

export function sampleGroup(id: string): SampleGroup {
  return sampleGroups.find((group) => group.id === id)!;
}

export function groupChildren(id: string): SampleGroup[] {
  return sampleGroups.filter((group) => group.parentId === id);
}

export function groupPath(id: string): SampleGroup[] {
  const path: SampleGroup[] = [];
  let group: SampleGroup | undefined = sampleGroup(id);
  while (group) {
    path.unshift(group);
    group = group.parentId ? sampleGroup(group.parentId) : undefined;
  }
  return path;
}

export const MAX_GROUP_LEVELS = 3;

/** La cabecera seleccionada ya identifica el supertipo; la ruta muestra sus niveles internos. */
export function locationPath(id: string): SampleGroup[] {
  return groupPath(id).slice(2);
}

export function groupTotals(id: string): { receivable: number; payable: number } {
  const group = sampleGroup(id);
  if (group.kind === 'account') {
    const { pending } = accountTotals(group);
    return { receivable: group.direction === 'receivable' ? pending : 0, payable: group.direction === 'payable' ? pending : 0 };
  }
  return groupChildren(id).reduce((sum, child) => {
    const totals = groupTotals(child.id);
    return { receivable: sum.receivable + totals.receivable, payable: sum.payable + totals.payable };
  }, { receivable: 0, payable: 0 });
}
