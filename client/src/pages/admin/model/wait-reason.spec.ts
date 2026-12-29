import { describe, expect, it } from 'vitest';
import type { IGameDTO } from '@entities/game';
import { waitReason } from './wait-reason';

const game = (over: Record<string, unknown> = {}) =>
  ({
    id: 'g',
    number: 3,
    season: 2026,
    status: 'draft',
    halfTimeAfter: 0,
    createdBy: 'ann',
    teams: [{ id: 't1' }, { id: 't2' }],
    statistics: [
      { playerId: 'a', teamId: 't1', isCaptain: true, position: 'GK' },
      { playerId: 'b', teamId: 't2', isCaptain: true, position: 'DEF' },
    ],
    confirmations: [],
    ...over,
  }) as unknown as IGameDTO;
const why = (over: Record<string, unknown>, canConfirm = true) =>
  waitReason(game(over), { me: 'me', canConfirm });

describe('waitReason: what a game waits for, in a few words (S10.197)', () => {
  it('published and skipped wait for nothing', () => {
    expect(why({ status: 'published' })).toBe('Counts in the ratings');
    expect(why({ status: 'skipped' })).toBe('No game that Saturday');
    expect(why({ status: 'skipped', skipReason: 'Storm' })).toBe('Storm');
  });

  it('names what is not filled in', () => {
    expect(why({ statistics: [] })).toBe('Squads are not drafted');
    expect(
      why({
        statistics: [
          { playerId: 'a', teamId: 't1', isCaptain: true },
          { playerId: 'b', teamId: 't2', isCaptain: false },
        ],
      }),
    ).toBe('To finish: captains');
  });

  it('then the open questions, with who closes them', () => {
    const todo = { id: 'q', kind: 'question', createdBy: 'me', doneAt: null };
    expect(why({ todos: [todo] })).toBe('Open: 1 question. Closed by you');
    expect(
      why({
        todos: [
          { ...todo, createdBy: 'x', createdByName: 'Anna' },
          { ...todo, id: 'c', kind: 'comment' },
        ],
      }),
    ).toBe('Open: 1 question · 1 comment. Closed by you and Anna');
  });

  it('then whose confirmation it needs', () => {
    expect(why({})).toBe('Its creator confirms first');
    expect(why({ createdBy: 'me' })).toBe(
      'Your confirmation sends it to review',
    );
    expect(
      why({ status: 'review', confirmations: [{ accountId: 'ann' }] }),
    ).toBe('Your confirmation publishes it');
    expect(
      why({
        status: 'review',
        createdBy: 'me',
        confirmations: [{ accountId: 'me' }],
      }),
    ).toBe('Another person confirms; you did');
    expect(why({ returnedBy: 'me' })).toBe('You changed it: send it back');
  });

  it('asks nobody for a confirmation he may not give', () => {
    expect(
      why({ status: 'review', confirmations: [{ accountId: 'ann' }] }, false),
    ).toBe('Another person confirms');
    expect(why({ createdBy: 'me' }, false)).toBe('Waits for a confirmation');
  });

  it('a new game with everything filled in is still to be saved as a draft', () => {
    expect(why({ status: 'new' })).toBe('Not finished in the wizard');
  });
});
