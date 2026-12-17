import { describe, expect, it } from 'vitest';
import { matchPlayers } from './match-players';

const players = [
  { id: '1', nickname: 'Big Falcon', number: 7 },
  { id: '2', nickname: 'Falco', number: 17 },
  { id: '3', nickname: 'Pike', number: null },
];

describe('matchPlayers (S10.91)', () => {
  it('a number matches the shirt exactly', () => {
    expect(matchPlayers(players, '7').map(p => p.id)).toEqual(['1']);
  });

  it('a text matches the nickname, the start of a word first, case aside', () => {
    expect(matchPlayers(players, 'fal').map(p => p.id)).toEqual(['1', '2']);
    expect(matchPlayers(players, 'ALCO').map(p => p.id)).toEqual(['1', '2']);
    expect(matchPlayers(players, 'ike').map(p => p.id)).toEqual(['3']);
  });

  it('an empty query finds nothing, and the list is capped', () => {
    expect(matchPlayers(players, '  ')).toEqual([]);
    expect(matchPlayers(players, 'a', 1)).toHaveLength(1);
  });
});
