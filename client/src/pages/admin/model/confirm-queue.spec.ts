import { describe, expect, it } from 'vitest';
import type { IGameDTO } from '@entities/game';
import { confirmedBy, isSaved, waitsFor } from './confirm-queue';

const game = (over: Partial<IGameDTO> = {}) =>
  ({
    status: 'draft',
    teams: [{ id: 't1' }, { id: 't2' }],
    statistics: [
      {
        playerId: 'a',
        teamId: 't1',
        isCaptain: true,
        position: 'GK',
        isMVP: true,
      },
      {
        playerId: 'b',
        teamId: 't2',
        isCaptain: true,
        position: 'DEF',
        isMVP: false,
      },
    ],
    confirmations: [],
    ...over,
  }) as unknown as IGameDTO;

describe('waitsFor: the drafts the signed-in person may confirm now', () => {
  it('a filled draft waits for anybody who has not confirmed it', () => {
    expect(waitsFor(game(), 'me')).toBe(true);
  });

  it('not when I confirmed it, nor a new or published game, nor without a person', () => {
    const mine = game({
      confirmations: [{ accountId: 'me', at: 'x' }],
    } as never);
    expect(waitsFor(mine, 'me')).toBe(false);
    expect(waitsFor(game({ status: 'new' } as never), 'me')).toBe(false);
    expect(waitsFor(game({ status: 'published' } as never), 'me')).toBe(false);
    expect(waitsFor(game(), undefined)).toBe(false);
  });

  it('not when the checklist fails, nor when I am the second of two who filled it', () => {
    expect(waitsFor(game({ statistics: [] } as never), 'me')).toBe(false);
    const filled = game({
      confirmations: [{ accountId: 'ann', at: 'x' }],
      editors: ['ann', 'me'],
    } as never);
    expect(waitsFor(filled, 'me')).toBe(false);
  });
});

describe('isSaved and confirmedBy: the counts of All games and Confirmed by me', () => {
  it('a placeholder of the season is not saved; new, draft, published, skipped are', () => {
    for (const status of ['new', 'draft', 'published', 'skipped'])
      expect(isSaved(game({ status } as never)), status).toBe(true);
    expect(isSaved(game({ status: 'furture' } as never))).toBe(false);
  });

  it('my confirmation on a draft or a published game; not on a new one, not of others', () => {
    const mine = { confirmations: [{ accountId: 'me', at: 'x' }] };
    expect(confirmedBy(game(mine as never), 'me')).toBe(true);
    expect(
      confirmedBy(game({ ...mine, status: 'published' } as never), 'me'),
    ).toBe(true);
    expect(confirmedBy(game({ ...mine, status: 'new' } as never), 'me')).toBe(
      false,
    );
    expect(confirmedBy(game(mine as never), 'ann')).toBe(false);
    expect(confirmedBy(game(mine as never), undefined)).toBe(false);
  });
});
