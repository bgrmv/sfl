import { describe, expect, it } from 'vitest';
import { nameKey, similarPeople, type KnownPerson } from './similar-people.js';

const people: KnownPerson[] = [
  { id: 'kite', nickname: 'Kite', name: 'Nikita', surname: 'Orlov' },
  { id: 'ivan', nickname: 'Falcon', name: 'Ivan', surname: 'Petrov' },
  { id: 'oleg', nickname: 'Bear', name: 'Oleg', surname: 'Petrov' },
  { id: 'old', nickname: 'Žanis', name: '', surname: '' },
];
const found = (nickname: string, name = '', surname = '') =>
  similarPeople({ nickname, name, surname }, people).map(s => [s.id, s.reason]);

describe('similarPeople (S10.46)', () => {
  it('the same nickname in another case or alphabet', () => {
    expect(found('KITE')).toEqual([['kite', 'same nickname']]);
    expect(found('Жанис')).toEqual([['old', 'same nickname']]);
    expect(found('Zanis')).toEqual([['old', 'similar nickname']]);
  });

  it('a nickname that is almost the same: Kit and Kite, one letter wrong', () => {
    expect(found('Kit')).toEqual([['kite', 'similar nickname']]);
    expect(found('Falkon')).toEqual([['ivan', 'similar nickname']]);
    expect(found('Falcn')).toEqual([['ivan', 'similar nickname']]);
  });

  it('short nicknames one letter apart are different people', () => {
    expect(found('Beat')).toEqual([['oleg', 'similar nickname']]);
    expect(
      similarPeople({ nickname: 'Max', name: '', surname: '' }, [
        { id: 'm', nickname: 'Mex' },
      ]),
    ).toEqual([]);
  });

  it('the same person by the name and the surname, in any alphabet and order', () => {
    expect(found('Rocket', 'Иван', 'Петров')).toEqual([['ivan', 'same name']]);
    expect(found('Rocket', 'Petrov', 'Ivan')).toEqual([['ivan', 'same name']]);
    expect(found('Rocket', 'Ivans', 'Petrovs')).toEqual([
      ['ivan', 'similar name'],
    ]);
  });

  it('namesakes by the surname alone are not doubled', () => {
    expect(found('Rocket', 'Denis', 'Petrov')).toEqual([]);
  });

  it('the surname of one is the nickname of the other', () => {
    expect(found('Orlov')).toEqual([['kite', 'nickname is a last name']]);
    expect(found('Rocket', 'Anna', 'Falcon')).toEqual([
      ['ivan', 'nickname is a last name'],
    ]);
  });

  it('the surest first; nothing typed finds nobody, one letter neither', () => {
    expect(found('Kit', 'Ivan', 'Petrov')).toEqual([
      ['ivan', 'same name'],
      ['kite', 'similar nickname'],
    ]);
    expect(found('')).toEqual([]);
    expect(found(' ', ' ', ' ')).toEqual([]);
    expect(found('K')).toEqual([]);
  });
});

describe('nameKey', () => {
  it('one spelling for Cyrillic, Latvian and plain Latin', () => {
    expect(nameKey('Щукин')).toBe(nameKey('Shchukin'));
    expect(nameKey('Юрий')).toBe(nameKey('Jurij'));
    expect(nameKey('Bērziņš')).toBe('berzinsh');
    expect(nameKey('  Anna-Maria  2 ')).toBe('anamaria2');
  });
});
