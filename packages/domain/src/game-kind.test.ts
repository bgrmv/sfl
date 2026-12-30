import { placeInSeason } from './season-calendar.js';
import { EnumGameStatus, gameRuleViolations } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';

import {
  afterEdit,
  confirmationRefusal,
  statusAfterConfirmation,
} from './game-confirmation.js';
import {
  countsInLeague,
  friendlyDay,
  invitedRowId,
  friendlyNumber,
  isFriendly,
} from './game-kind.js';
import { gameTag, gameTagSlug, readGameTag } from './game-tag.js';
import { matchesSeasonCalendar } from './season-calendar.js';

const day = (iso: string) => new Date(`${iso}T10:00:00.000Z`);

describe('the kind of a game (GLOSSARY: Дружеская игра, S10.227)', () => {
  it('a game without a kind is a game of the league', () => {
    expect(isFriendly({})).toBe(false);
    expect(isFriendly({ kind: 'league' })).toBe(false);
    expect(isFriendly({ kind: 'friendly' })).toBe(true);
  });

  it('only a published game of the league counts', () => {
    expect(countsInLeague({ status: 'published' })).toBe(true);
    expect(countsInLeague({ status: 'review' })).toBe(false);
    expect(countsInLeague({ status: 'published', kind: 'friendly' })).toBe(
      false,
    );
    expect(countsInLeague(null)).toBe(false);
  });

  it('its number is its day, never a week of the season', () => {
    expect(friendlyNumber(day('2026-12-31'))).toBe(20261231);
    expect(friendlyDay(20261231)).toBe('2026-12-31');
    expect(friendlyDay(43)).toBeNull();
    expect(friendlyDay(20261399)).toBeNull();
  });
});

describe('the day of a friendly game', () => {
  const game = (iso: string, season: number, number: number) => ({
    kind: 'friendly' as const,
    playedAt: day(iso),
    season,
    number,
  });

  it('is any day but a Saturday, that is of the league (S10.231)', () => {
    expect(matchesSeasonCalendar(game('2026-12-31', 2027, 20261231)).ok).toBe(
      true,
    );
    expect(matchesSeasonCalendar(game('2022-12-31', 2023, 20221231))).toEqual({
      ok: false,
      reason: 'saturday',
    });
  });

  it('decides the season and the number', () => {
    expect(matchesSeasonCalendar(game('2026-12-31', 2026, 20261231))).toEqual({
      ok: false,
      reason: 'season',
    });
    expect(matchesSeasonCalendar(game('2026-12-31', 2027, 4))).toEqual({
      ok: false,
      reason: 'number',
    });
  });

  it('a game of the league still needs a Saturday', () => {
    expect(
      matchesSeasonCalendar({
        playedAt: day('2026-12-31'),
        season: 2027,
        number: 4,
      }),
    ).toEqual({ ok: false, reason: 'not-saturday' });
  });
});

describe('the publication of a friendly game', () => {
  const draft = {
    kind: 'friendly' as const,
    status: EnumGameStatus.Draft,
    createdBy: 'author',
  };

  it('one person publishes it, not only its creator', () => {
    for (const who of ['author', 'other']) {
      expect(confirmationRefusal(draft, who)).toBeNull();
      expect(statusAfterConfirmation(draft, who)).toBe('published');
    }
  });

  it('an open item of the to-do list still stops it', () => {
    expect(
      confirmationRefusal(
        { ...draft, todos: [{ doneAt: null }] as never },
        'author',
      ),
    ).toBe('todos');
  });

  it('a game of the league still needs two people', () => {
    const league = { status: EnumGameStatus.Draft, createdBy: 'author' };
    expect(statusAfterConfirmation(league, 'author')).toBe('review');
    expect(confirmationRefusal(league, 'other')).toBe('author-first');
  });

  it('a change of a published one keeps it published', () => {
    const confirmations = [{ accountId: 'author' }];
    const game = {
      ...draft,
      status: EnumGameStatus.Published,
      confirmations,
    };
    expect(afterEdit(game, 'other')).toEqual({
      status: 'published',
      confirmations,
    });
  });
});

describe('the rules of a published friendly game', () => {
  const row = (playerId: string, teamId: string, over = {}) => ({
    playerId,
    teamId,
    isCaptain: true,
    isMVP: true,
    goalsByFoot: 1,
    ...over,
  });
  const game = {
    kind: 'friendly' as const,
    status: EnumGameStatus.Published,
    season: 2027,
    teams: [{ id: 'y' }, { id: 'r' }],
    statistics: [row('a', 'y'), row('b', 'r')],
  };
  const rules = (g: Parameters<typeof gameRuleViolations>[0]) =>
    gameRuleViolations(g).map(v => v.rule);

  it('needs no positions, no order of the goals and no half-time', () => {
    expect(rules(game)).toEqual([]);
    expect(rules({ ...game, kind: 'league' })).toEqual(
      expect.arrayContaining(['P-01', 'P-03', 'P-09', 'P-10']),
    );
  });

  it('needs the captains and an MVP', () => {
    expect(
      rules({
        ...game,
        statistics: [
          row('a', 'y', { isMVP: false }),
          row('b', 'r', { isCaptain: false, isMVP: false }),
        ],
      }),
    ).toEqual(['captain', 'mvp-missing']);
  });

  it('a player of both teams still played a half for each', () => {
    const twice = (halves: [object | null, object | null], teamId: string) =>
      row('c', teamId, { isCaptain: false, halves });
    const played = { position: null, positionDetail: null };
    const withRows = (rows: object[]) =>
      ({ ...game, statistics: [...game.statistics, ...rows] }) as typeof game;
    expect(
      rules(withRows([twice([played, null], 'y'), twice([null, played], 'r')])),
    ).toEqual([]);
    expect(
      rules(
        withRows([twice([played, played], 'y'), twice([played, played], 'r')]),
      ),
    ).toEqual(['P-08']);
  });
});

describe('the own tag of a friendly game', () => {
  it('is its day', () => {
    expect(gameTag(2027, 20261231)).toBe('2026-12-31');
    expect(gameTagSlug(2027, 20261231)).toBe('2026-12-31');
    expect(readGameTag('#2026-12-31')).toEqual({
      season: 2027,
      number: 20261231,
    });
    expect(readGameTag('2026-13-31')).toBeNull();
  });
});

describe('the place of a game in its season', () => {
  it('a league game stands by its number', () => {
    expect(placeInSeason(1)).toBe(1);
    expect(placeInSeason(52)).toBe(52);
  });
  it('a friendly game stands between the Saturdays around its day', () => {
    // 26 December 2026 is game 4, 2 January 2027 is game 5
    expect(placeInSeason(20261231)).toBeGreaterThan(4);
    expect(placeInSeason(20261231)).toBeLessThan(5);
  });
  it('one on a Saturday stands right after the league game of that day', () => {
    expect(placeInSeason(20261226)).toBeGreaterThan(4);
    expect(placeInSeason(20261226)).toBeLessThan(placeInSeason(20261227));
  });
});

describe('the id of an invited player in the rows', () => {
  it('has the form of the id of a player and is the same for the same person', () => {
    const user = '0A1B2C3D-4e5f-4678-9abc-def012345678';
    expect(invitedRowId(user)).toBe('0a1b2c3d4e5f46789abcdef0');
    expect(invitedRowId(user.toLowerCase())).toBe(invitedRowId(user));
  });
});
