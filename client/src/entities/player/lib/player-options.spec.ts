import { describe, expect, it } from 'vitest';
import { leagueActivity } from '@sfl/domain';
import { groupOptions } from '@shared/ui/kit';
import {
  gamesToActivity,
  offeredPlayers,
  PLAYER_FILTERS,
  playerOptions,
} from './player-options';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const stat = (playerId: string, isCaptain = false) => ({ playerId, isCaptain });
const TODAY = day('2026-11-19');

const players = [
  { id: 'a', displayName: 'Alex', shortName: 'Alex' },
  { id: 'b', displayName: 'Boris', shortName: 'Boris' },
  { id: 'c', displayName: 'Chris', shortName: 'Chris' },
];

describe('who is offered in a list of choice (S8.32)', () => {
  const people = [
    { id: 'a', nickname: 'Alex', user: { name: 'A' } },
    { id: 'b', nickname: 'Boris', user: { archived: true } },
    { id: 'c', nickname: 'Chris', user: { deceased: true } },
    { id: 'd', displayName: 'Dan', shortName: 'Dan' },
  ];

  it('the archived are not, the deceased stay for the old games', () => {
    expect(offeredPlayers(people).map(p => p.id)).toEqual(['a', 'c', 'd']);
  });

  it('whoever is chosen already stays in the list', () => {
    expect(offeredPlayers(people, new Set(['b'])).map(p => p.id)).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });
});

describe('player options for sfl-select (S10.84)', () => {
  it('turns published games into the input of the activity rule, drafts are skipped', () => {
    const games = [
      {
        status: 'published',
        playedAt: day('2026-11-12'),
        statistics: [stat('a', true), stat('b')],
      },
      {
        status: 'draft',
        playedAt: day('2026-11-05'),
        statistics: [stat('c', true)],
      },
    ];
    const a = leagueActivity(gamesToActivity(games), TODAY);
    expect([...a.active].sort()).toEqual(['a', 'b']);
    expect([...a.recentCaptains]).toEqual(['a']);
  });

  it('puts recent captains in "Recent" and the rest in "Others", with initials as the avatar', () => {
    const activity = leagueActivity(
      [
        {
          playedAt: day('2026-11-12'),
          playerIds: ['a', 'b'],
          captainIds: ['a'],
        },
      ],
      TODAY,
    );
    const options = playerOptions(players, { activity, recent: 'captains' });
    expect(options.find(o => o.id === 'a')).toMatchObject({
      group: 'Recent',
      avatar: 'A',
    });
    expect(options.find(o => o.id === 'b')?.group).toBe('Others');
    expect(options.find(o => o.id === 'c')?.group).toBe('Others');
  });

  it('"Recent" stands above "Others" whoever comes first in the list of players', () => {
    const activity = leagueActivity(
      [
        {
          playedAt: day('2026-11-12'),
          playerIds: ['a', 'c'],
          captainIds: ['c'],
        },
      ],
      TODAY,
    );
    const groups = groupOptions(
      playerOptions(players, { activity, recent: 'captains' }),
    );
    expect(groups.map(g => [g.title, g.items.map(o => o.id)])).toEqual([
      ['Recent', ['c']],
      ['Others', ['a', 'b']],
    ]);
  });

  it('disables a player of the other team with the reason', () => {
    const activity = leagueActivity([], TODAY);
    const options = playerOptions(players, {
      activity,
      recent: 'captains',
      disabledReason: id => (id === 'b' ? 'In the other team' : null),
    });
    expect(options.find(o => o.id === 'b')?.disabled).toBe('In the other team');
    expect(options.find(o => o.id === 'a')?.disabled).toBeUndefined();
  });

  it('puts the numbers of a player under his name (S10.127)', () => {
    const activity = leagueActivity([], TODAY);
    const chip = { icon: 'goal', value: '4', label: 'Goals' };
    const options = playerOptions(players, {
      activity,
      recent: 'captains',
      stats: id => (id === 'a' ? [chip] : []),
    });
    expect(options.find(o => o.id === 'a')?.stats).toEqual([chip]);
    expect(options.find(o => o.id === 'b')?.stats).toBeUndefined();
  });

  it('marks the active players and the recent captains for the filter chips (S10.83)', () => {
    const activity = leagueActivity(
      [
        {
          playedAt: day('2026-11-12'),
          playerIds: ['a', 'b'],
          captainIds: ['a'],
        },
      ],
      TODAY,
    );
    const options = playerOptions(players, { activity, recent: 'captains' });
    expect(options.map(o => o.traits)).toEqual([
      ['active', 'recentCaptain'],
      ['active'],
      [],
    ]);
    expect(PLAYER_FILTERS.map(f => f.key)).toEqual(['active', 'recentCaptain']);
  });

  it('nobody is rare while the history of the games is not known', () => {
    const options = playerOptions(players, {
      activity: leagueActivity([], TODAY),
      recent: 'captains',
    });
    expect(options.every(o => o.traits?.includes('active'))).toBe(true);
  });
});
