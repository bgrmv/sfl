import { describe, expect, it } from 'vitest';

import { displayName, displayNames, type NamedPerson } from './person-name.js';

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
  it('the signed-in read the name and the surname, a guest the first letter of the surname', () => {
    expect(displayName(ivan, 'whole')).toBe('Ivan Petrov');
    expect(displayName(ivan, 'initial')).toBe('Ivan P.');
  });

  it('a guest never gets the whole surname, whatever is missing', () => {
    for (const name of ['Ivan', '', undefined]) {
      for (const nickname of ['Vanya', '', undefined]) {
        expect(
          displayName({ ...ivan, name, nickname }, 'initial'),
        ).not.toContain('Petrov');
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

describe('displayNames: namesakes', () => {
  const names = (people: NamedPerson[], view: 'whole' | 'initial' = 'whole') =>
    Object.fromEntries(displayNames(people, view));

  it('the same name and surname, case aside: the shirt number tells them apart', () => {
    const twin = { ...ivan, id: '2', name: 'ivan', number: 10 };
    expect(names([ivan, twin])).toEqual({
      1: { displayName: 'Ivan Petrov #7', shortName: 'Ivan Petrov #7' },
      2: { displayName: 'ivan Petrov #10', shortName: 'ivan Petrov #10' },
    });
  });

  it('a namesake without a number stays without it', () => {
    const twin = { ...ivan, id: '2', number: undefined };
    expect(names([ivan, twin])[2].displayName).toBe('Ivan Petrov');
    expect(names([ivan, twin])[1].displayName).toBe('Ivan Petrov #7');
  });

  it('different surnames with one first letter are namesakes for a guest only', () => {
    const other = { ...ivan, id: '2', surname: 'Popov', number: 10 };
    expect(names([ivan, other], 'initial')[2].displayName).toBe('Ivan P. #10');
    expect(names([ivan, other])[2].displayName).toBe('Ivan Popov');
  });

  it('a tight place: the initial of the name and the surname, the whole name when that repeats', () => {
    const other = { ...ivan, id: '2', name: 'Oleg' };
    const igor = { ...ivan, id: '3', name: 'Igor' };
    expect(names([ivan, other])[2].shortName).toBe('O. Petrov');
    expect(names([ivan, igor])[1].shortName).toBe('Ivan Petrov');
    expect(names([ivan, igor])[3].shortName).toBe('Igor Petrov');
  });

  it('for a guest the short name is the shown one: there is no surname to shorten to', () => {
    expect(names([ivan], 'initial')[1]).toEqual({
      displayName: 'Ivan P.',
      shortName: 'Ivan P.',
    });
  });

  it('a nickname in place of the name is not cut', () => {
    expect(names([{ ...ivan, surname: '' }])[1].shortName).toBe('Vanya');
  });
});
