import { describe, expect, it } from 'vitest';
import { closersOf, countToCheck, toCheckText } from './to-check';

describe('to check: what keeps a game from the vote (S10.157)', () => {
  it('counts the open items only; an item without a kind is a question', () => {
    expect(
      countToCheck(1, [{}, { kind: 'comment' }, { doneAt: '2026-12-25' }]),
    ).toEqual({ required: 1, questions: 1, comments: 1, total: 3 });
    expect(countToCheck(0, undefined).total).toBe(0);
  });

  it('says only the sections that have something', () => {
    expect(toCheckText(countToCheck(0, []))).toBe('');
    expect(toCheckText(countToCheck(2, [{ kind: 'comment' }]))).toBe(
      '2 required · 1 comment',
    );
    expect(toCheckText(countToCheck(0, [{}, {}]))).toBe('2 questions');
  });

  it('names whose items are open, each once, the signed-in person first', () => {
    const by = (createdBy: string, createdByName: string, doneAt?: string) => ({
      createdBy,
      createdByName,
      doneAt,
    });
    const items = [
      by('ann', 'Anna'),
      by('me', 'Me'),
      by('ann', 'Anna'),
      by('bob', 'Bob', 'x'),
      by('ola', 'Ola'),
    ];
    expect(closersOf(items, 'me')).toBe('you, Anna and Ola');
    expect(closersOf([by('ann', '')], 'me')).toBe('someone');
    expect(closersOf([], 'me')).toBe('');
  });
});
