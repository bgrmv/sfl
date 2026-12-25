import { describe, expect, it } from 'vitest';
import {
  FIRST_ARCHIVE_SEASON,
  processQueue,
  queueSummary,
  queueWeeks,
  type QueueGame,
} from './process-queue.js';
import { FIRST_SEASON, weeksInSeason } from './season-calendar.js';

const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`);
// Games 1, 2 and 3 of S26/27 are behind: 5, 12 and 19 December
const TODAY = day('2026-12-20');
const game = (
  season: number,
  number: number,
  status: string,
  note = '',
): QueueGame => ({ id: `${season}-${number}`, season, number, status, note });
const stateOf = (games: QueueGame[], season: number, number: number) =>
  processQueue(games, TODAY).find(
    w => w.season === season && w.number === number,
  )?.state;

describe('processQueue (GLOSSARY: Очередь обработки)', () => {
  it('has every past Saturday since 2011, the newest first', () => {
    const weeks = processQueue([], TODAY);
    expect(weeks.slice(0, 4).map(w => [w.season, w.number])).toEqual([
      [2027, 3],
      [2027, 2],
      [2027, 1],
      [2026, weeksInSeason(2026)],
    ]);
    expect(weeks.at(-1)).toMatchObject({ season: FIRST_SEASON, number: 1 });
    expect(weeks.every(w => w.state === 'waiting')).toBe(true);
  });

  it('today and the future are not in it', () => {
    const weeks = processQueue([], day('2026-12-19'));
    expect(weeks[0]).toMatchObject({ season: 2027, number: 2 });
  });

  it('a week without a game or with a game without statistics waits', () => {
    expect(stateOf([], 2027, 1)).toBe('waiting');
    expect(stateOf([game(2027, 1, 'new', 'text')], 2027, 1)).toBe('waiting');
  });

  it('a draft and a game on review are in work, the rest is done', () => {
    expect(stateOf([game(2027, 1, 'draft')], 2027, 1)).toBe('started');
    expect(stateOf([game(2027, 1, 'review')], 2027, 1)).toBe('started');
    expect(stateOf([game(2027, 1, 'published')], 2027, 1)).toBe('published');
    expect(stateOf([game(2027, 1, 'skipped')], 2027, 1)).toBe('skipped');
  });
});

describe('queueSummary', () => {
  const weeks = processQueue(
    [
      game(2027, 3, 'published'),
      game(2027, 2, 'new', 'BMW - HONDA 4:1'),
      game(2026, 1, 'draft', 'a note'),
      game(2026, 2, 'skipped'),
    ],
    TODAY,
  );
  const s = queueSummary(weeks);

  it('counts the states, the notes only of the waiting weeks', () => {
    expect(s.total).toBe(weeks.length);
    expect(s).toMatchObject({
      started: 1,
      published: 1,
      skipped: 1,
      withNote: 1,
    });
    expect(s.waiting).toBe(weeks.length - 3);
  });

  it('counts each season, the oldest first', () => {
    expect(s.seasons[0].season).toBe(FIRST_SEASON);
    expect(s.seasons.at(-1)).toEqual({
      season: 2027,
      waiting: 2,
      started: 0,
      published: 1,
      skipped: 0,
    });
  });

  it('counts the archive 1980-2010 apart: it waits for nothing', () => {
    let archive = 0;
    for (let y = FIRST_ARCHIVE_SEASON; y < FIRST_SEASON; y++)
      archive += weeksInSeason(y);
    expect(FIRST_ARCHIVE_SEASON).toBe(1980);
    expect(s.archive).toBe(archive);
  });

  it('the next one is the newest waiting week with a note, else the newest waiting one', () => {
    expect(s.next).toEqual({ season: 2027, number: 2 });
    expect(queueSummary(processQueue([], TODAY)).next).toEqual({
      season: 2027,
      number: 3,
    });
    expect(queueSummary([]).next).toBeNull();
  });
});

describe('queueWeeks', () => {
  const weeks = processQueue(
    [
      game(2027, 3, 'published'),
      game(2027, 2, 'new', 'text'),
      game(2027, 1, 'review', 'text'),
      game(2026, 2, 'skipped'),
    ],
    TODAY,
  );
  const numbers = (show: Parameters<typeof queueWeeks>[1], season?: number) =>
    queueWeeks(weeks, show, season).map(w => `${w.season}/${w.number}`);

  it('filters by the state and the note', () => {
    expect(numbers('note')).toEqual(['2027/2']);
    expect(numbers('started')).toEqual(['2027/1']);
    expect(numbers('processed')).toEqual(['2027/3', '2026/2']);
    expect(numbers('waiting', 2027)).toEqual(['2027/2']);
    expect(numbers('no-note', 2027)).toEqual([]);
    expect(numbers('no-note', 2026)).toHaveLength(weeksInSeason(2026) - 1);
  });
});
