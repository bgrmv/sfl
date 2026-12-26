import { describe, expect, it } from 'vitest';

import {
  displayName,
  displayNames,
  publicNickname,
  type NamedPerson,
} from './person-name.js';

const person = (id: string, rest: Partial<NamedPerson> = {}): NamedPerson => ({
  id,
  ...rest,
});
const ivan = person('1', {
  name: 'Ivan',
  surname: 'Petrov',
  nickname: 'Vanya',
  number: 7,
});

describe('displayName: one person (GLOSSARY: Показ имени, S10.95)', () => {
  it('the admin area reads the name and the surname, the rest of the site the first letter of the surname', () => {
    expect(displayName(ivan, 'whole')).toBe('Ivan Petrov');
    expect(displayName(ivan, 'initial')).toBe('Ivan P.');
  });

  it('outside the admin area the whole surname never shows, whatever is missing', () => {
    for (const name of ['Ivan', '', undefined]) {
      for (const nickname of ['Vanya', 'Petrov', 'Петров', '', undefined]) {
        expect(
          displayName({ ...ivan, name, nickname }, 'initial'),
        ).not.toMatch(/Petrov|Петров/);
      }
    }
  });

  it('without a name or a surname the nickname tells who it is, then the part that is known', () => {
    expect(displayName({ ...ivan, surname: ' ' }, 'whole')).toBe('Vanya');
    expect(displayName({ ...ivan, name: '' }, 'initial')).toBe('Vanya');
    expect(displayName(person('1', { name: 'Ivan' }), 'whole')).toBe('Ivan');
    expect(displayName(person('1', { surname: 'Petrov' }), 'whole')).toBe(
      'Petrov',
    );
    expect(
      displayName(person('1', { surname: 'Petrov', number: 7 }), 'initial'),
    ).toBe('Player 7');
  });

  it('nothing is known of the person: a former player by the number, else by the id', () => {
    expect(displayName(person('abcdef', { number: 7 }), 'whole')).toBe(
      'Former player 7',
    );
    expect(displayName(person('abcdef'), 'initial')).toBe('Former player cdef');
  });

  it('the first letter of any alphabet, in upper case', () => {
    expect(displayName({ ...ivan, surname: 'ābele' }, 'initial')).toBe(
      'Ivan Ā.',
    );
  });
});

describe('publicNickname: a nickname that says the hidden surname is hidden too', () => {
  it.each([
    ['Gromov', 'Gromov'],
    [' gromov ', 'Gromov'],
    ['Громов', 'Gromov'],
    ['Gromov', 'Громов'],
    ['Berzins', 'Bērziņš'],
    ['Захаров', 'Zaharovs'],
    ['Zakharov', 'Захаров'],
    ['Шубин', 'Šubins'],
    ['Щукин', 'Shchukin'],
    ['Юрьев', 'Jurjevs'],
    ['Царёв', 'Tsarev'],
    ['Белый', 'Bely'],
    ['Gromov7', 'Gromov'],
    ['Igor Gromov', 'Gromov'],
    ['Van Dam', 'van Dam'],
  ])('"%s" of a person called "%s" is hidden', (nickname, surname) => {
    expect(publicNickname({ nickname, surname })).toBe('');
  });

  it.each([
    ['Wolf', 'Gromov'],
    ['Gromych', 'Gromov'],
    ['Gromov', ''],
    ['Li', 'Lin'],
  ])('"%s" of a person called "%s" stays', (nickname, surname) => {
    expect(publicNickname({ nickname, surname })).toBe(nickname);
  });

  it('no nickname is an empty one', () => {
    expect(publicNickname({ surname: 'Gromov' })).toBe('');
  });
});

describe('displayNames: namesakes', () => {
  const names = (people: NamedPerson[], view: 'whole' | 'initial' = 'whole') =>
    Object.fromEntries(displayNames(people, view));

  it('the same name and surname, case aside: the shirt number tells them apart', () => {
    const twin = { ...ivan, id: '2', name: 'ivan', number: 10 };
    expect(names([ivan, twin])).toEqual({
      1: 'Ivan Petrov #7',
      2: 'ivan Petrov #10',
    });
  });

  it('a namesake without a number stays without it', () => {
    const twin = { ...ivan, id: '2', number: undefined };
    expect(names([ivan, twin])).toEqual({
      1: 'Ivan Petrov #7',
      2: 'Ivan Petrov',
    });
  });

  it('different surnames with one first letter are namesakes outside the admin area only', () => {
    const other = { ...ivan, id: '2', surname: 'Popov', number: 10 };
    expect(names([ivan, other], 'initial')[2]).toBe('Ivan P. #10');
    expect(names([ivan, other])[2]).toBe('Ivan Popov');
  });
});
