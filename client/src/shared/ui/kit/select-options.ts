import type { StatChip } from './stat-chips';

/** Contract of `sfl-select`: knows nothing about players (S10.83). `disabled` holds the reason. */
export interface SelectOption {
  id: string;
  label: string;
  avatar?: string;
  /** The picture instead of the letters of `avatar` (S15.4). */
  photo?: string | null;
  icon?: string;
  /** Small text on the right, e.g. `10/5/6`. */
  meta?: string;
  /** Numbers under the label, each with the icon of its metric (S10.127). */
  stats?: readonly StatChip[];
  group?: string;
  /** The reason the option cannot be chosen; shown instead of `meta`. */
  disabled?: string;
}

export interface SelectGroup {
  title: string;
  items: SelectOption[];
}

export function filterOptions(
  options: readonly SelectOption[],
  query: string,
): SelectOption[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [...options];
  return options.filter(x => x.label.toLocaleLowerCase().includes(q));
}

/** Groups keep the order in which they first appear; inside a group options are alphabetical. */
export function groupOptions(options: readonly SelectOption[]): SelectGroup[] {
  const groups = new Map<string, SelectOption[]>();
  for (const x of options) {
    const key = x.group ?? '';
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  return [...groups].map(([title, items]) => ({
    title,
    items: items.sort((a, b) => a.label.localeCompare(b.label)),
  }));
}

/** Index of the next enabled option from `from` in the direction; stays when there is none, -1 if nothing is enabled. */
export function nextEnabled(
  flat: readonly SelectOption[],
  from: number,
  step: 1 | -1,
): number {
  for (let i = from + step; i >= 0 && i < flat.length; i += step) {
    if (!flat[i].disabled) return i;
  }
  if (from >= 0 && from < flat.length && !flat[from].disabled) return from;
  return flat.findIndex(x => !x.disabled);
}
