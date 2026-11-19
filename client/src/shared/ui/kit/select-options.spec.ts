import { describe, expect, it } from 'vitest';
import {
  filterOptions,
  groupOptions,
  nextEnabled,
  type SelectOption,
} from './select-options';

const o = (
  id: string,
  label: string,
  extra: Partial<SelectOption> = {},
): SelectOption => ({ id, label, ...extra });

const LIST = [
  o('1', 'Zed', { group: 'Recent' }),
  o('2', 'Alex', { group: 'Recent' }),
  o('3', 'Boris', { group: 'Others' }),
  o('4', 'Anna', { group: 'Others', disabled: 'Captain of the other team' }),
  o('5', 'Ян'),
];

describe('select options (S10.83)', () => {
  it('finds by a part of the label, ignoring case and spaces around', () => {
    expect(filterOptions(LIST, '  AN ').map(x => x.id)).toEqual(['4']);
  });
  it('finds Cyrillic and keeps everything for an empty query', () => {
    expect(filterOptions(LIST, 'я').map(x => x.id)).toEqual(['5']);
    expect(filterOptions(LIST, '')).toHaveLength(5);
  });
  it('groups in the order the groups first appear and sorts inside a group', () => {
    const groups = groupOptions(LIST);
    expect(groups.map(g => g.title)).toEqual(['Recent', 'Others', '']);
    expect(groups[0].items.map(x => x.label)).toEqual(['Alex', 'Zed']);
    expect(groups[1].items.map(x => x.label)).toEqual(['Anna', 'Boris']);
  });
  it('gives an empty list for an empty result', () => {
    expect(groupOptions([])).toEqual([]);
  });
  it('moves the cursor over enabled options only and stops at the ends', () => {
    const flat = groupOptions(LIST).flatMap(g => g.items); // Alex Zed Anna(off) Boris Ян
    expect(nextEnabled(flat, 1, 1)).toBe(3);
    expect(nextEnabled(flat, 3, -1)).toBe(1);
    expect(nextEnabled(flat, 4, 1)).toBe(4);
    expect(nextEnabled(flat, 0, -1)).toBe(0);
  });
  it('returns -1 when nothing can be chosen', () => {
    expect(nextEnabled([o('a', 'A', { disabled: 'x' })], -1, 1)).toBe(-1);
  });
});
