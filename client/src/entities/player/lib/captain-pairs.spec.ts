import type { PairSuggestion } from '@sfl/domain';
import { pairReason } from './captain-pairs';

const pair = (patch: Partial<PairSuggestion>): PairSuggestion => ({
  first: 'a',
  second: 'b',
  meetings: 0,
  gamesTogether: 4,
  waitingSince: 3,
  rolesBroken: false,
  final: false,
  planned: false,
  calendar: null,
  ...patch,
});

describe('pairReason (S10.136)', () => {
  it('says the meetings, the games, the wait and the drafts', () => {
    expect(pairReason(pair({ planned: true }))).toBe(
      'Not met yet · 4 games of the two · waiting since game 3 · drafts keep alternating to the end of the regular stage',
    );
    expect(
      pairReason(pair({ meetings: 2, waitingSince: null, rolesBroken: true })),
    ).toBe(
      'Met 2 times · 4 games of the two · a first game as captain · one of them repeats the last draft',
    );
    expect(pairReason(pair({ meetings: 1 }))).toBe(
      'Met once · 4 games of the two · waiting since game 3',
    );
    expect(pairReason(pair({ final: true }))).toBe('Play-off match');
    expect(pairReason(pair({ calendar: 12, rolesBroken: true }))).toBe(
      'Calendar game 12 · Not met yet · 4 games of the two · waiting since game 3 · one of them repeats the last draft',
    );
  });
});
