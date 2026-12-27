import { describe, expect, it } from 'vitest';
import { hiddenNames } from './hidden-names';

describe('hiddenNames (S10.218)', () => {
  const who = { surname: 'Petrov', nickname: 'Vanya' };

  it.each([
    [{}, ''],
    [{ surnameHidden: true }, 'Surname hidden'],
    [{ nicknameHidden: true }, 'Nickname hidden'],
    [
      { surnameHidden: true, nicknameHidden: true },
      'Surname and nickname hidden',
    ],
    // A choice about a name that is not there hides nothing
    [{ nicknameHidden: true, nickname: '' }, ''],
  ])('%o: "%s"', (choice, words) => {
    expect(hiddenNames({ ...who, ...choice })).toBe(words);
  });
});
