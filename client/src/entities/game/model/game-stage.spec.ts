import { describe, expect, it } from 'vitest';
import { gameStage, gameStageLook, type GameStageInput } from './game-stage';

/** Friday 18 Dec 2026: the next game day is Saturday 19 Dec. */
const today = new Date(2026, 11, 18, 12);
const day = (d: number, m = 11) => new Date(2026, m, d, 12);
const base: GameStageInput = {
  created: true,
  status: 'draft',
  day: day(19),
  today,
};
const of = (i: Partial<GameStageInput>) => gameStage({ ...base, ...i });

describe('gameStage: one word for the stage of a game (S10.145)', () => {
  it('a saved game is a draft, on review, published or skipped', () => {
    expect(of({ status: 'draft' })).toBe('draft');
    expect(of({ status: 'new' })).toBe('draft');
    expect(of({ status: 'review' })).toBe('review');
    expect(of({ status: 'published' })).toBe('published');
    expect(of({ status: 'skipped' })).toBe('skipped');
  });

  it('a game not created yet: the next game day, a later one, a passed one', () => {
    expect(of({ created: false, day: day(19) })).toBe('next');
    expect(of({ created: false, day: day(26) })).toBe('later');
    expect(of({ created: false, day: day(12) })).toBe('missing');
    expect(of({ created: false, day: null })).toBe('next');
  });

  it('on a Saturday the game of the day is the next one', () => {
    const saturday = new Date(2026, 11, 19, 20);
    expect(of({ created: false, day: day(19), today: saturday })).toBe('next');
  });

  it('every stage has an icon, a word and what it means', () => {
    const stages = [
      'next',
      'later',
      'missing',
      'draft',
      'review',
      'published',
      'skipped',
    ] as const;
    for (const s of stages.map(gameStageLook)) {
      expect(s.icon).not.toBe('');
      expect(s.label).not.toBe('');
      expect(s.hint).not.toBe('');
    }
    expect(gameStageLook('review').label).toBe('On review');
    expect(gameStageLook('later').label).toBe('No game yet');
  });
});
