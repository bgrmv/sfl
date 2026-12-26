import { describe, expect, it } from 'vitest';
import { accountOf, activeSince, inView, leaguePlayers } from './player-list';

const season = (captained: string[] = []) => ({
  totalGames: 5,
  totalGoals: 0,
  totalAssists: 0,
  totalMvp: 0,
  captainedGamesIds: captained,
  ancientRatingSystem: { totalPoints: 1 },
  positionalRatingSystem: { totalPoints: 1 },
});

const players = [
  {
    id: 'captain',
    displayName: 'Cap',
    position: 'DEF',
    positionDetail: 'SEA',
    user: { name: 'Ivan', hasGoogle: true, email: 'a@example.test' },
    metadata: { bySeason: { '2027': season(['g1', 'g2']) } },
  },
  {
    id: 'entrant',
    displayName: 'Ent',
    tournamentSeasons: [2027],
    user: { name: 'Olga', email: 'b@example.test' },
    metadata: { bySeason: { '2026': season(['g0']) } },
  },
  { id: 'gone', displayName: 'Gone', user: { name: 'Max', archived: true } },
  { id: 'late', displayName: 'Late', user: { name: 'Ann', deceased: true } },
];

const rows = (active: ReadonlySet<string> | null = new Set(['captain'])) =>
  leaguePlayers(players, 2027, 'Ancient', active);
const ids = (view: Parameters<typeof inView>[1]) =>
  rows()
    .filter(r => inView(r, view))
    .map(r => r.id);

describe('the list of players of the admin (S10.184)', () => {
  it('a captain is made by the games of the season, the tournament is apart', () => {
    expect(rows().map(r => [r.id, r.captained, r.entrant])).toEqual([
      ['captain', 2, false],
      ['entrant', 0, true],
      ['gone', 0, false],
      ['late', 0, false],
    ]);
  });

  it('the status: the state of the account first, then who played lately', () => {
    expect(rows().map(r => r.status)).toEqual([
      'Active',
      'Rare',
      'In the archive',
      'Passed away',
    ]);
    // Not known yet: nobody is called rare
    expect(rows(null).map(r => r.status)).toEqual([
      '',
      '',
      'In the archive',
      'Passed away',
    ]);
  });

  it('the views: everybody, the active, the captains of the season, the archive', () => {
    expect(ids('All')).toEqual(['captain', 'entrant', 'gone', 'late']);
    expect(ids('Active')).toEqual(['captain']);
    expect(ids('Captains')).toEqual(['captain', 'entrant']);
    expect(ids('Archive')).toEqual(['gone']);
  });

  it('the account in words, never the address', () => {
    expect(rows().map(r => r.account)).toEqual([
      'Google',
      'Not signed in yet',
      'None',
      'None',
    ]);
    expect(JSON.stringify(rows())).not.toContain('@example.test');
    expect(accountOf({ user: 'u1' })).toBe('None');
  });

  it('the usual position as its code, to sort and to filter', () => {
    expect(rows()[0]).toMatchObject({
      position: 'DEF',
      positionDetail: 'SEA',
      positionCode: 'DS',
    });
    expect(rows()[1].positionCode).toBe('');
  });

  it('the last six months lie in this season and the one before', () => {
    expect(activeSince(new Date('2026-12-25T12:00:00Z'))).toBe('2026-1');
    expect(activeSince(new Date('2026-10-01T12:00:00Z'))).toBe('2026-1');
    expect(activeSince(new Date('2026-04-01T12:00:00Z'))).toBe('2025-1');
  });
});
