import { byName } from '@shared/i18n';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { signal } from '@angular/core';

export type SortDir = 'asc' | 'desc';
export interface Sort {
  key: string;
  dir: SortDir;
}

export type FieldType = 'text' | 'number' | 'choice';
export interface FilterField {
  key: string;
  label: string;
  type: FieldType;
  /**
   * The values to pick from (`choice`), as the rows have them; a function when they come
   * from the data. A row value may be a list: `is` means it has the value (S10.102).
   */
  options?: readonly string[] | (() => readonly string[]);
  /** The words of a value that is a key (`draw`); without it the value is shown as it is. */
  nameOf?: (value: string) => string;
}

/** A field whose name follows the language of the page. */
export const namedField = (
  key: string,
  type: FieldType,
  name: () => string,
): FilterField => ({
  key,
  type,
  get label() {
    return name();
  },
});

/** A value of a `choice` as people read it. */
export const optionName = (field: FilterField, value: string): string =>
  field.nameOf?.(value) ?? value;

/** The values a `choice` field offers. */
export const optionsOf = (field: FilterField): readonly string[] =>
  typeof field.options === 'function' ? field.options() : (field.options ?? []);

/** Positive: is, contains, ≥, ≤. Negative: is not, does not contain, <, >. */
export type FilterOp =
  'is' | 'isNot' | 'contains' | 'notContains' | 'gte' | 'lte' | 'gt' | 'lt';

export interface Filter {
  field: string;
  op: FilterOp;
  value: string;
}

/** A condition in words of the page, a comparison of numbers as its sign. */
export function opLabel(op: FilterOp): string {
  const words = KIT_TEXTS().table;
  switch (op) {
    case 'gte':
      return '≥';
    case 'lte':
      return '≤';
    case 'gt':
      return '>';
    case 'lt':
      return '<';
    default:
      return words[op];
  }
}

export const OPS: Record<FieldType, FilterOp[]> = {
  text: ['contains', 'notContains', 'is', 'isNot'],
  number: ['is', 'isNot', 'gte', 'lte', 'gt', 'lt'],
  choice: ['is', 'isNot'],
};

type Row = Record<string, unknown>;

const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase();

export function matches(row: Row, f: Filter, fields: readonly FilterField[]) {
  const type = fields.find(x => x.key === f.field)?.type ?? 'text';
  const raw = row[f.field];
  if (type === 'choice') {
    const values = (Array.isArray(raw) ? raw : [raw]).map(norm);
    const has = values.includes(norm(f.value));
    return f.value === '' || (f.op === 'isNot' ? !has : has);
  }
  if (type === 'number') {
    const missing = raw === null || raw === undefined || raw === '';
    if (missing && !Number.isNaN(Number(f.value)) && f.value !== '') {
      return f.op === 'isNot';
    }
    const a = Number(raw);
    const b = Number(f.value);
    if (f.value === '' || Number.isNaN(b)) {
      return true;
    }
    switch (f.op) {
      case 'is':
        return a === b;
      case 'isNot':
        return a !== b;
      case 'gte':
        return a >= b;
      case 'lte':
        return a <= b;
      case 'gt':
        return a > b;
      case 'lt':
        return a < b;
      default:
        return true;
    }
  }
  const a = norm(raw);
  const b = norm(f.value);
  if (!b) {
    return true;
  }
  switch (f.op) {
    case 'is':
      return a === b;
    case 'isNot':
      return a !== b;
    case 'contains':
      return a.includes(b);
    case 'notContains':
      return !a.includes(b);
    default:
      return true;
  }
}

/** Every filter must hold (AND). */
export const applyFilters = <T extends object>(
  rows: readonly T[],
  filters: readonly Filter[],
  fields: readonly FilterField[],
): T[] => rows.filter(r => filters.every(f => matches(r as Row, f, fields)));

/** Stable; numbers by value, text without case, empty values always last. */
export function sortRows<T extends object>(
  rows: readonly T[],
  sort: Sort | null,
): T[] {
  if (!sort) {
    return [...rows];
  }
  const sign = sort.dir === 'asc' ? 1 : -1;
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  return rows
    .map((row, i) => ({ row, i }))
    .sort((x, y) => {
      const a = (x.row as Row)[sort.key];
      const b = (y.row as Row)[sort.key];
      if (empty(a) || empty(b)) {
        return Number(empty(a)) - Number(empty(b)) || x.i - y.i;
      }
      const c =
        typeof a === 'number' && typeof b === 'number'
          ? a - b
          : byName(String(a), String(b));
      return c * sign || x.i - y.i;
    })
    .map(x => x.row);
}

/** State of one table: the sort, the filters and the pipeline over rows. */
export class TableQuery {
  readonly sort = signal<Sort | null>(null);
  readonly filters = signal<Filter[]>([]);

  constructor(
    readonly fields: readonly FilterField[],
    private readonly initial: Sort | null = null,
  ) {
    this.sort.set(initial);
  }

  /** asc, then desc, then back to the natural order. */
  toggle(key: string) {
    const s = this.sort();
    this.sort.set(
      !s || s.key !== key
        ? { key, dir: 'asc' }
        : s.dir === 'asc'
          ? { key, dir: 'desc' }
          : this.initial,
    );
  }

  add(filter: Filter) {
    this.filters.update(list => [...list, filter]);
  }
  /** One value of a field from a ready list, instead of the former one; `''` for any. */
  pick(field: string, value: string) {
    this.filters.update(list => [
      ...list.filter(f => f.field !== field || f.op !== 'is'),
      ...(value ? [{ field, op: 'is' as const, value }] : []),
    ]);
  }
  /** What the ready list of the field shows. */
  picked(field: string): string {
    return (
      this.filters().find(f => f.field === field && f.op === 'is')?.value ?? ''
    );
  }
  remove(index: number) {
    this.filters.update(list => list.filter((_, i) => i !== index));
  }
  clear() {
    this.filters.set([]);
  }

  apply<T extends object>(rows: readonly T[]): T[] {
    return sortRows(
      applyFilters(rows, this.filters(), this.fields),
      this.sort(),
    );
  }
}
