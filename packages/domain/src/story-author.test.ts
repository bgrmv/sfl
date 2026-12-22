import { describe, expect, it } from 'vitest';

import { storyAuthorName } from './story-author.js';

describe('storyAuthorName (GLOSSARY: Автор истории, S10.132)', () => {
  it('the first name, the initial of the surname and the nickname', () => {
    expect(
      storyAuthorName({ name: 'Ivo', surname: 'Petrov', nickname: 'Ivo11' }),
    ).toBe('Ivo P. (Ivo11)');
  });

  it('no nickname: the name and the initial only', () => {
    expect(storyAuthorName({ name: 'Ivo', surname: 'petrov' })).toBe('Ivo P.');
  });

  it('no surname: the name and the nickname', () => {
    expect(
      storyAuthorName({ name: 'Ivo', surname: ' ', nickname: 'Ivo11' }),
    ).toBe('Ivo (Ivo11)');
  });

  it('no first name: the nickname alone, never the surname', () => {
    expect(
      storyAuthorName({ name: '', surname: 'Petrov', nickname: 'Ivo11' }),
    ).toBe('Ivo11');
  });

  it('neither a name nor a nickname: no name to show', () => {
    expect(storyAuthorName({ surname: 'Petrov' })).toBeUndefined();
    expect(storyAuthorName({ name: ' ', nickname: null })).toBeUndefined();
  });

  it('the initial of a surname in another alphabet', () => {
    expect(storyAuthorName({ name: 'Иво', surname: 'Ăbele' })).toBe('Иво Ă.');
  });
});
