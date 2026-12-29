import { byName } from '@shared/i18n';
import { applyFilters, type FilterField } from '@shared/lib/table-query';
import type { StatChip } from './stat-chips';

/** Contract of `sfl-select`: knows nothing about players (S10.83). `disabled` holds the reason. */
export interface SelectOption {
  id: string;
  label: string;
  /** Found by this too, not shown: the nickname of a person. */
  also?: string;
  /** The id of a player: the label is a name with the hint who he is (S10.95). */
  person?: string;
  avatar?: string;
  /** The picture instead of the letters of `avatar` (S15.4). */
  photo?: string | null;
  icon?: string;
  /** Small text on the right, e.g. `10/5/6`. */
  meta?: string;
  /** Numbers in the line of the label, the main ones first: a narrow list shows only those (S10.83). */
  stats?: readonly StatChip[];
  group?: string;
  /** The reason the option cannot be chosen; shown instead of `stats` and `meta`. */
  disabled?: string;
  /** What the option is, by the keys of the filter chips: `active` (S10.83). */
  traits?: readonly string[];
}

/** One filter chip: the options with a trait or, by "is not", the ones without it. */
export interface SelectFilter {
  /** The trait of an option. */
  key: string;
  label: string;
}

export interface SelectFilterChoice {
  on: boolean;
  op: 'is' | 'isNot';
}

/** By the key of a filter; one that is not here is off and says "is". */
export type SelectFilterState = Readonly<Record<string, SelectFilterChoice>>;

const TRAITS: FilterField = { key: 'traits', label: '', type: 'choice' };

/** All the chips that are on must hold, by the same rules as the filters of a table. */
export function filterByTraits<T extends { traits?: readonly string[] }>(
  options: readonly T[],
  filters: readonly SelectFilter[],
  state: SelectFilterState,
): T[] {
  return applyFilters(
    options,
    filters
      .filter(f => state[f.key]?.on)
      .map(f => ({ field: TRAITS.key, op: state[f.key].op, value: f.key })),
    [TRAITS],
  );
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
  return options.filter(x =>
    [x.label, x.also ?? ''].some(text => text.toLocaleLowerCase().includes(q)),
  );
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
    items: items.sort((a, b) => byName(a.label, b.label)),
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
