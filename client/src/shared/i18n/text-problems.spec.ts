import { describe, expect, it } from 'vitest';
import { textProblems } from './text-problems';

const EN = { a: 'A', deep: { b: 'B' }, say: (name: string) => `Hi ${name}` };

describe('textProblems', () => {
  it('a whole translation has none', () => {
    expect(
      textProblems(EN, {
        a: 'А',
        deep: { b: 'Б' },
        say: (name: string) => `Привет, ${name}`,
      }),
    ).toEqual([]);
  });

  it('names what is missing, empty, extra or does not use its parameter', () => {
    expect(
      textProblems(EN, {
        a: ' ',
        deep: { c: 'В' },
        say: () => 'Привет',
      }),
    ).toEqual([
      'a: empty',
      'deep.b: missing',
      'deep.c: not in English',
      'say: parameter 1 is not used',
    ]);
  });
});
