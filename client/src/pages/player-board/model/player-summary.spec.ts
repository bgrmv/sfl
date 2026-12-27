import type { PlayerSeasonGamesDTO } from '@sfl/schemas';
import type { MetadataView } from '@entities/player';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { barsOf, figuresOf, placeNote, saturdayGames } from './player-summary';
import { PLAYER_PAGE_TEXTS } from '../i18n';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

const data = {
  season: 2027,
  lastNumber: 4,
  games: [
    {
      id: 'g1',
      number: 1,
      ancient: { totalPoints: 3, outcome: 'W' },
      positional: { totalPoints: 6, outcome: 'W' },
    },
    {
      id: 'g3',
      number: 3,
      ancient: { totalPoints: 0, outcome: 'L' },
      positional: { totalPoints: -2, outcome: 'L' },
    },
  ],
} as PlayerSeasonGamesDTO;

describe('player summary (S10.192)', () => {
  it('has every game of the league up to the last one, the missed ones too', () => {
    expect(saturdayGames(data, 'Ancient')).toEqual([
      { number: 1, points: 3, outcome: 'W' },
      { number: 2, points: null, outcome: null },
      { number: 3, points: 0, outcome: 'L' },
      { number: 4, points: null, outcome: null },
    ]);
  });

  it('a season without the positional system shows the ancient points', () => {
    const old = {
      ...data,
      games: data.games.map(g => ({ ...g, positional: null })),
    };
    expect(saturdayGames(old, 'Positional')[0].points).toBe(3);
  });

  it('draws points above zero and below it on one scale', () => {
    expect(barsOf([6, null, -2, 0])).toEqual([
      { from: 25, size: 75 },
      { from: 25, size: 0 },
      { from: 0, size: 25 },
      { from: 25, size: 0 },
    ]);
    expect(barsOf([0, null])).toEqual([
      { from: 0, size: 0 },
      { from: 0, size: 0 },
    ]);
  });

  it('names the place in words', () => {
    expect(
      [1, 2, 3, 4, 11, 12, 13, 21, 22, 113].map(
        PLAYER_PAGE_TEXTS().figures.place,
      ),
    ).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '113th',
    ]);
  });

  it('says who shares the place', () => {
    const rows = [
      { rank: 1, pts: 9 },
      { rank: 2, pts: 7 },
      { rank: 2, pts: 7 },
      { rank: 4, pts: 1 },
    ];
    expect(placeNote(rows, 1, 9)).toBe('9 points');
    expect(placeNote(rows, 2, 7)).toBe('7 points, shared with 1 more');
    expect(placeNote(rows, 4, 1)).toBe('1 point');
  });

  it('puts the place, the goals with assists and the share of wins first', () => {
    const meta = {
      totalGames: 6,
      totalGoals: 4,
      totalGoalsByHead: 1,
      totalAssists: 3,
      gamesResults: [],
      gamesIds: [],
      captainedGamesIds: [],
      ancientRatingSystem: {
        plusMinus: 9,
        lastResult: 3,
        totalPoints: 7,
        totalWonGames: 4,
        gamesOutcomes: ['L', 'D', 'W', 'W', 'W', 'W'],
      },
    } as unknown as MetadataView;
    const rows = [{ rank: 3, pts: 7 }];
    expect(figuresOf(meta, 'Ancient', 3, rows)).toEqual([
      { value: '3rd', label: 'Place', note: '7 points' },
      {
        value: '4 + 3',
        label: 'Goals and assists',
        note: '1.2 a game, 1 by head',
      },
      { value: '67%', label: 'Games won', note: '4 of 6, 4 in a row' },
    ]);
    // Not in the ranking: the points stand alone
    expect(figuresOf(meta, 'Ancient', null, rows)[0]).toEqual({
      value: '7',
      label: 'Points',
      note: 'not in the ranking',
    });
  });
});

describe('the summary in Latvian (S10.211)', () => {
  beforeEach(async () => {
    showLanguage('lv');
    await loadTexts('lv');
  });
  afterEach(() => showLanguage('en'));

  it('the place is an ordinal number and the points have their form', () => {
    expect(PLAYER_PAGE_TEXTS().figures.place(3)).toBe('3.');
    expect(placeNote([{ rank: 1, pts: 21 }], 1, 21)).toBe('21 punkts');
  });
});
