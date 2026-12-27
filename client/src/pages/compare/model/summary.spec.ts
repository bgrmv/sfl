import type { CaptainResults, PlayerRecord } from '@sfl/schemas';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { afterEach, describe, expect, it } from 'vitest';
import { captainsSummary, playersSummary } from './summary';

const who = (name: string, pts: number, goals: number, days = 10) => ({
  name,
  pts,
  goals,
  days,
});
const record = (won: number, draws: number, lost: number): PlayerRecord => ({
  games: won + draws + lost,
  won,
  draws,
  lost,
});
const captain = (won: number, lost: number): CaptainResults => ({
  first: record(won, 0, 0),
  second: record(0, 0, lost),
  goalsFor: 0,
  goalsAgainst: 0,
});

describe('playersSummary (S10.194)', () => {
  it.each([
    [[7, 5], [7, 5], 'Level on points and goals.'],
    [[7, 6], [7, 5], 'Level on points, Andy leads by 1 goal.'],
    [[9, 5], [7, 5], 'Andy leads by 2 points, level on goals.'],
    [[7, 1], [8, 4], 'Wolf leads by 1 point and 3 goals.'],
    [[9, 1], [7, 4], 'Andy leads by 2 points, Wolf by 3 goals.'],
  ] as const)('%j against %j', ([p1, g1], [p2, g2], text) => {
    expect(playersSummary(who('Andy', p1, g1), who('Wolf', p2, g2))).toBe(text);
  });

  it('names who makes more per game only when the points do not say it', () => {
    expect(playersSummary(who('Andy', 9, 5, 9), who('Wolf', 8, 5, 6))).toBe(
      'Andy leads by 1 point, level on goals. Wolf makes more points per game.',
    );
    expect(playersSummary(who('Andy', 7, 5, 5), who('Wolf', 7, 5, 6))).toBe(
      'Level on points and goals. Andy makes more points per game.',
    );
    expect(
      playersSummary(who('Andy', 9, 5, 6), who('Wolf', 7, 5, 6)),
    ).not.toContain('per game');
  });

  it('says that there are too few games instead of judging per game', () => {
    expect(playersSummary(who('Andy', 7, 5, 1), who('Wolf', 7, 5, 6))).toBe(
      'Level on points and goals. Andy has 1 game: too early to judge.',
    );
    expect(playersSummary(who('Andy', 7, 5, 2), who('Wolf', 7, 5, 4))).toBe(
      'Level on points and goals. Andy has 2 games, Wolf has 4 games: too early to judge.',
    );
  });
});

describe('captainsSummary (S10.194)', () => {
  const names = ['Andy', 'Wolf'] as const;

  it('the win rate, then the meetings', () => {
    expect(
      captainsSummary(names, {
        a: captain(2, 3),
        b: captain(3, 2),
        meetings: record(2, 1, 0),
      }),
    ).toBe(
      'Wolf wins more often as captain: 60% against 40%. Andy leads 2–0 against each other.',
    );
  });

  it('level and never met are words too', () => {
    const same = { a: captain(3, 3), b: captain(4, 4) };
    expect(captainsSummary(names, { ...same, meetings: record(0, 0, 0) })).toBe(
      'Level on win rate as captain: 50% each. They have not met as captains.',
    );
    expect(captainsSummary(names, { ...same, meetings: record(1, 0, 1) })).toBe(
      'Level on win rate as captain: 50% each. Level against each other in 2 games.',
    );
  });

  it('a captain with few or no games is not judged', () => {
    expect(
      captainsSummary(names, {
        a: captain(0, 0),
        b: captain(4, 4),
        meetings: record(0, 0, 0),
      }),
    ).toBe(
      'They have not met as captains. Andy has no games as captain: too early to judge.',
    );
  });
});

describe('the outcome in the language of the page (S10.212)', () => {
  afterEach(() => showLanguage('en'));
  const names = ['Andy B.', 'Wolf'] as const;

  it('Russian: names are not declined, no doubled full stop after an initial', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    expect(playersSummary(who('Andy B.', 9.5, 1, 2), who('Wolf', 7, 4))).toBe(
      'По очкам впереди Andy B.: +2,5 очка, по голам — Wolf: +3 гола. Матчи: Andy B. —\u00A02; судить рано.',
    );
    expect(
      captainsSummary(names, {
        a: captain(3, 2),
        b: captain(2, 3),
        meetings: record(2, 1, 0),
      }),
    ).toBe(
      'По проценту побед в роли капитана впереди Andy B.: 60\u00A0% против 40\u00A0%. В личных встречах впереди Andy B.: 2–0.',
    );
  });

  it('Latvian', async () => {
    showLanguage('lv');
    await loadTexts('lv');
    expect(playersSummary(who('Andy B.', 8, 5), who('Wolf', 7, 4))).toBe(
      'Vadībā Andy B.: +1 punkts un +1 vārti.',
    );
    expect(
      captainsSummary(names, {
        a: captain(0, 0),
        b: captain(4, 4),
        meetings: record(0, 0, 0),
      }),
    ).toBe(
      'Kā kapteiņi viņi vēl nav tikušies. Spēles kapteiņa lomā: Andy B. –\u00A00; spriest vēl ir par agru.',
    );
  });
});
