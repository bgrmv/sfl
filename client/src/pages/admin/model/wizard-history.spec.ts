import { describe, expect, it } from 'vitest';
import type { GameChangeDTO } from '@sfl/schemas';
import { changeLine, type HistoryNames } from './wizard-history';

const names: HistoryNames = {
  player: id => ({ p1: 'Petrov', p2: 'Sidorov' })[id] ?? '',
  team: id => ({ t1: 'Team Petrov', t2: 'Red' })[id] ?? '',
};
const line = (change: Partial<GameChangeDTO> & { field: string }) =>
  changeLine({ before: null, after: null, ...change }, names);

describe('changeLine: a change of a game in words (S10.158)', () => {
  it('a number of a player opens the statistics', () => {
    expect(
      line({
        field: 'goalsByFoot',
        playerId: 'p1',
        teamId: 't1',
        before: 2,
        after: 3,
      }),
    ).toEqual({ place: 'Petrov', text: 'goals by foot: 2 → 3', step: 3 });
  });

  it('marks, medals, halves and injuries in words', () => {
    const text = (field: string, before: unknown, after: unknown) =>
      line({ field, playerId: 'p1', before, after } as never).text;
    expect(text('isMVP', false, true)).toBe('MVP: no → yes');
    expect(text('mvpPlace', null, 1)).toBe('MVP medal: none → gold');
    expect(text('half2', '', null)).toBe('2nd half: no position → not played');
    expect(text('half1', 'DEF · DS', 'GK')).toBe('1st half: DEF · DS → GK');
    expect(text('injuredInHalf', null, 2)).toBe('injury: none → 2nd half');
  });

  it('the squad opens the draft, a captain the captains', () => {
    expect(
      line({ field: 'team', playerId: 'p2', before: null, after: 't2' }),
    ).toEqual({
      place: 'Sidorov',
      text: 'team: not in the game → Red',
      step: 2,
    });
    expect(
      line({ field: 'isCaptain', playerId: 'p2', before: false, after: true }),
    ).toMatchObject({ text: 'captain: no → yes', step: 1 });
  });

  it('a goal of the order names its author and the assists', () => {
    const goal = (
      authorId: string,
      assistIds: string[] = [],
      teamId = 't1',
    ) => ({
      kind: 'head' as const,
      teamId,
      authorId,
      assistIds,
    });
    expect(
      line({
        field: 'goal',
        goal: 2,
        before: goal('p1'),
        after: goal('p1', ['p2']),
      }),
    ).toEqual({
      place: 'Goal 2',
      text: 'Header, Petrov → Header, Petrov, assist Sidorov',
      step: 4,
    });
    expect(line({ field: 'goal', goal: 1, after: goal('p2') }).text).toBe(
      'none → Header, Sidorov',
    );
    // How the attack before an own goal ended, and who was the last on the ball (S10.222)
    const own = { ...goal('p1'), kind: 'own' as const };
    expect(
      line({
        field: 'goal',
        goal: 1,
        before: own,
        after: { ...own, attack: 'head', attackerId: 'p2' },
      }).text,
    ).toBe(
      'Own goal, Petrov → Own goal after a header, Petrov, last touch Sidorov',
    );
    // Only the team differs: it is named
    expect(
      line({
        field: 'goal',
        goal: 1,
        before: goal('p1'),
        after: goal('p1', [], 't2'),
      }).text,
    ).toBe('Header, Petrov, Team Petrov → Header, Petrov, Red');
  });

  it('the game itself: the date, a skipped week, the half-time', () => {
    expect(
      line({
        field: 'playedAt',
        before: '2027-01-09T12:00:00.000Z',
        after: '2027-01-16T12:00:00.000Z',
      }),
    ).toEqual({
      place: 'Game',
      text: 'date: 9 January 2027 → 16 January 2027',
      step: 0,
    });
    expect(line({ field: 'halfTimeAfter', after: 0 })).toEqual({
      place: 'Goal order',
      text: 'half-time: not set → before the first goal',
      step: 4,
    });
    expect(line({ field: 'season', before: 2026, after: 2027 }).text).toBe(
      'season: S25/26 → S26/27',
    );
  });

  it('a text is only said to be changed; an unknown field is not lost', () => {
    expect(line({ field: 'description' })).toEqual({
      place: 'Story',
      text: 'the story was changed',
      step: 5,
    });
    expect(line({ field: 'weather', before: 'sun', after: 'rain' })).toEqual({
      place: 'Game',
      text: 'weather: sun → rain',
      step: 0,
    });
  });

  it('a player who is gone from the league still has a place', () => {
    expect(
      line({ field: 'assists', playerId: 'gone', before: 0, after: 1 }).place,
    ).toBe('Former player');
  });
});
