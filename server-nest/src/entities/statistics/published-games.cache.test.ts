import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PUBLISHED_GAMES_TTL_MS,
  PublishedGamesCache,
} from './published-games.cache';

describe('PublishedGamesCache (S13.8)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads once until it is cleared', async () => {
    const cache = new PublishedGamesCache();
    const load = vi.fn(async () => 'games');
    await Promise.all([cache.get(load), cache.get(load)]);
    await cache.get(load);
    expect(load).toHaveBeenCalledTimes(1);

    cache.clear();
    await cache.get(load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not keep a read that began before the change', async () => {
    const cache = new PublishedGamesCache();
    let finish!: (value: string) => void;
    const old = cache.get(() => new Promise<string>(r => (finish = r)));
    cache.clear();
    finish('before');
    expect(await old).toBe('before');
    expect(await cache.get(async () => 'after')).toBe('after');
  });

  it('does not keep a failure', async () => {
    const cache = new PublishedGamesCache();
    await expect(
      cache.get(() => Promise.reject(new Error('no database'))),
    ).rejects.toThrow('no database');
    expect(await cache.get(async () => 'games')).toBe('games');
  });

  it('reads again after the time is over', async () => {
    vi.useFakeTimers();
    const cache = new PublishedGamesCache();
    await cache.get(async () => 'old');
    vi.advanceTimersByTime(PUBLISHED_GAMES_TTL_MS);
    expect(await cache.get(async () => 'new')).toBe('new');
  });
});
