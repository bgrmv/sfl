import { describe, expect, it } from 'vitest';
import { nextDuel } from './next-duel';

const pair = (first: string, second: string, reason = '') => ({
  firstId: first,
  secondId: second,
  first: first.toUpperCase(),
  second: second.toUpperCase(),
  reason,
});
const record = (id: string, w: number, d: number, l: number) => ({
  id,
  no: 7,
  games: w + d + l,
  w,
  d,
  l,
  form: 'WL',
  formInjured: [],
});
const met = {
  aId: 'a',
  bId: 'b',
  a: 'A',
  b: 'B',
  text: '2–1–0',
  sub: '3 games',
  tone: 'lead' as const,
};
const numberOf = (id: string) => (id === 'a' ? 50 : null);

describe('nextDuel: the pair of the next Saturday (S10.190)', () => {
  it('the first suggestion is the duel, the others wait as spare pairs', () => {
    const d = nextDuel(
      [pair('a', 'b', 'Met 3 times'), pair('a', 'c'), pair('c', 'b')],
      [met],
      [record('a', 2, 0, 1)],
      numberOf,
    )!;
    expect(d.sides[0]).toEqual({
      id: 'a',
      name: 'A',
      draft: '1st draft',
      number: 50,
      record: '2–0–1',
      form: 'WL',
      formInjured: [],
    });
    // Never led a game: no record, not 0–0–0
    expect(d.sides[1]).toMatchObject({ draft: '2nd draft', record: '' });
    expect(d.meetings).toBe('2–1–0');
    expect(d.reason).toBe('Met 3 times');
    expect(d.spare).toEqual([
      { firstId: 'a', secondId: 'c', first: 'A', second: 'C' },
      { firstId: 'c', secondId: 'b', first: 'C', second: 'B' },
    ]);
  });

  it('the record of the two is told from the side of the first draft', () => {
    expect(nextDuel([pair('b', 'a')], [met], [], numberOf)!.meetings).toBe(
      '0–1–2',
    );
    expect(nextDuel([pair('a', 'c')], [met], [], numberOf)!.meetings).toBe('');
  });

  it('nothing is suggested: no duel', () => {
    expect(nextDuel([], [met], [], numberOf)).toBeNull();
  });
});
