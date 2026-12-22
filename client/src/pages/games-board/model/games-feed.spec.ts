import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { GamesFeed } from './games-feed';

/** A season of `total` games, newest first: 12, 11, … */
const season = (total: number) => (_: number, offset: number) =>
  of(
    Array.from({ length: total }, (_, i) => total - i).slice(
      offset,
      offset + 10,
    ),
  );

describe('GamesFeed (S10.102)', () => {
  it('opens a season with its 10 newest games and goes on from where it stopped', () => {
    const feed = new GamesFeed(season(12), 10);
    feed.open(2026);
    expect(feed.items()).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
    expect(feed.done()).toBe(false);
    feed.more();
    expect(feed.items()).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(feed.done()).toBe(true);
    // The end: no more requests
    feed.more();
    expect(feed.items()).toHaveLength(12);
  });

  it('the same season of another kind (drafts too) starts over', () => {
    const asked: [number, number][] = [];
    const feed = new GamesFeed((s, offset) => {
      asked.push([s, offset]);
      return season(12)(s, offset);
    }, 10);
    feed.open(2026);
    feed.open(2026);
    expect(asked).toHaveLength(1);
    feed.open(2026, 'drafts');
    expect(asked).toEqual([
      [2026, 0],
      [2026, 0],
    ]);
    expect(feed.items()).toHaveLength(10);
  });

  it('a portion of exactly 10 asks once more and then ends on an empty one', () => {
    const asked: number[] = [];
    const feed = new GamesFeed((s, offset) => {
      asked.push(offset);
      return season(10)(s, offset);
    }, 10);
    feed.open(2026);
    expect(feed.done()).toBe(false);
    feed.more();
    expect(asked).toEqual([0, 10]);
    expect(feed.done()).toBe(true);
  });

  it('does not ask twice while a portion is on its way', () => {
    const answer = new Subject<number[]>();
    let calls = 0;
    const feed = new GamesFeed(() => (calls++, answer), 10);
    feed.open(2026);
    expect(feed.first()).toBe(true);
    feed.more();
    expect(calls).toBe(1);
    answer.next([1]);
    expect(feed.first()).toBe(false);
  });

  it('another season starts over and ignores a late answer of the old one', () => {
    const old = new Subject<number[]>();
    const feed = new GamesFeed(
      (s, offset) => (s === 2025 ? old : season(3)(s, offset)),
      10,
    );
    feed.open(2025);
    feed.open(2026);
    old.next([99]);
    expect(feed.items()).toEqual([3, 2, 1]);
  });

  it('an error is shown and the same portion can be asked again', () => {
    let fail = true;
    const feed = new GamesFeed(
      (s, offset) =>
        fail ? throwError(() => new Error('x')) : season(2)(s, offset),
      10,
    );
    feed.open(2026);
    expect(feed.error()).toBe(true);
    fail = false;
    feed.more();
    expect(feed.error()).toBe(false);
    expect(feed.items()).toEqual([2, 1]);
  });
});
