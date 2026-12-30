import { describe, expect, it } from 'vitest';

import { birthdayAhead, birthdaysAhead } from './birthdays.js';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('the next birthday of a person (GLOSSARY: «День рождения», S10.180)', () => {
  it.each([
    ['today', '1994-12-25', '2026-12-25', '2026-12-25', 0, 32],
    ['in three days', '1994-12-28', '2026-12-25', '2026-12-28', 3, 32],
    [
      'yesterday: a year to wait',
      '1994-12-24',
      '2026-12-25',
      '2027-12-24',
      364,
      33,
    ],
    ['over the New Year', '1994-01-01', '2026-12-30', '2027-01-01', 2, 33],
    [
      '29 February in a leap year',
      '1992-02-29',
      '2028-02-28',
      '2028-02-29',
      1,
      36,
    ],
    [
      '29 February in another year',
      '1992-02-29',
      '2027-02-27',
      '2027-02-28',
      1,
      35,
    ],
    ['the day after it', '1992-02-29', '2027-03-01', '2028-02-29', 365, 36],
  ])('%s', (_name, born, today, on, inDays, turns) => {
    expect(birthdayAhead(day(born), day(today))).toEqual({
      on: day(on),
      inDays,
      turns,
    });
  });

  it('the time of the day does not matter', () => {
    expect(
      birthdayAhead(day('1994-12-25'), new Date('2026-12-25T23:59:00Z')).inDays,
    ).toBe(0);
  });
});

describe('the birthdays the site tells about', () => {
  const today = day('2026-12-25');
  const person = (
    id: string,
    born: string | null,
    visibility?: string | null,
  ) => ({
    id,
    birthDate: born ? day(born) : null,
    birthdayVisibility: visibility as never,
  });

  it('from today to the end of the third month ahead, the nearest first (S10.235)', () => {
    const people = [
      person('last', '1990-03-31', 'day'),
      person('later', '1990-04-01', 'day'),
      person('today', '1990-12-25', 'day'),
      person('past', '1990-12-24', 'day'),
    ];
    expect(
      birthdaysAhead(people, today).map(b => [b.id, b.on, b.inDays]),
    ).toEqual([
      ['today', '2026-12-25', 0],
      ['last', '2027-03-31', 96],
    ]);
  });

  it('the whole last month, whatever the day of today is', () => {
    const born = [
      person('a', '1990-04-30', 'day'),
      person('b', '1990-05-01', 'day'),
    ];
    for (const now of ['2027-01-01', '2027-01-31']) {
      expect(birthdaysAhead(born, day(now)).map(b => b.id)).toEqual(['a']);
    }
    // 29 February is told as the 28th, the last day of a window that ends in February
    expect(
      birthdaysAhead([person('leap', '1992-02-29', 'day')], day('2026-11-30')),
    ).toMatchObject([{ on: '2027-02-28' }]);
  });

  it('nobody without the own consent, whatever the date', () => {
    const people = [
      person('silent', '1990-12-25'),
      person('null', '1990-12-25', null),
      person('hidden', '1990-12-25', 'hidden'),
      person('unknown', '1990-12-25', 'everything'),
      person('no date', null, 'age'),
    ];
    expect(birthdaysAhead(people, today)).toEqual([]);
  });

  it('the age only of who shows it; the answer has no year of birth', () => {
    const [a, b] = birthdaysAhead(
      [person('a', '1990-12-25', 'day'), person('b', '1994-12-26', 'age')],
      today,
    );
    expect(a).toEqual({ id: 'a', on: '2026-12-25', inDays: 0 });
    expect(b).toEqual({ id: 'b', on: '2026-12-26', inDays: 1, turns: 32 });
  });
});
