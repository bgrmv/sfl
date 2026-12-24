import type { FanOption } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { fanLabel, fanOfOption, fanOptions } from './wizard-fans';

const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const candidates: FanOption[] = [
  {
    userId: U(1),
    label: 'Ivan "Ace" Petrov',
    playerId: 'a',
    kind: 'player',
    recent: true,
  },
  { userId: U(2), label: 'Bee', playerId: 'b', kind: 'player', recent: false },
  {
    userId: U(3),
    label: 'Anna Ozola',
    playerId: null,
    kind: 'fan',
    recent: false,
  },
  {
    userId: U(4),
    label: 'Zane Liepa',
    playerId: null,
    kind: 'user',
    recent: true,
  },
];

describe('fanOptions: who may be chosen as a fan (S10.141)', () => {
  it('Recent first, then Others, each in the order of the server', () => {
    const options = fanOptions({ candidates, fans: [], playing: new Set() });
    expect(options.map(o => [o.label, o.group])).toEqual([
      ['Ivan "Ace" Petrov', 'Recent'],
      ['Zane Liepa', 'Recent'],
      ['Bee', 'Others'],
      ['Anna Ozola', 'Others'],
    ]);
    expect(options[0].id).toBe(U(1));
  });

  it('neither a player of the squads nor a fan already chosen is offered', () => {
    const options = fanOptions({
      candidates,
      fans: [{ userId: U(3) }],
      playing: new Set(['a']),
    });
    expect(options.map(o => o.id)).toEqual([U(4), U(2)]);
  });
});

describe('fanOfOption and fanLabel (S10.141)', () => {
  it('an option becomes a fan with the full name and the player', () => {
    expect(fanOfOption(U(1), candidates)).toEqual({
      userId: U(1),
      name: 'Ivan "Ace" Petrov',
      playerId: 'a',
    });
    expect(fanOfOption(U(9), candidates)).toBeNull();
  });

  it('a chosen fan is named as the candidate, else by the public name of the server', () => {
    expect(
      fanLabel({ userId: U(3), name: 'Anna O.', playerId: null }, candidates),
    ).toBe('Anna Ozola');
    expect(
      fanLabel(
        { userId: U(9), name: 'Former user', playerId: null },
        candidates,
      ),
    ).toBe('Former user');
  });
});
