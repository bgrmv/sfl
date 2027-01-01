import { describe, expect, it } from 'vitest';

import {
  displayName,
  displayNames,
  hintAdds,
  nameHint,
  publicNickname,
  type NamedPerson,
  type NameView,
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
const hidden = { ...ivan, surnameHidden: true };

describe('displayName: one person (GLOSSARY: Показ имени, S10.95)', () => {
  it('everybody reads the name and the surname; a hidden one is a letter outside the admin area (S10.168)', () => {
    expect(displayName(ivan, 'staff')).toBe('Ivan Petrov');
    expect(displayName(ivan, 'site')).toBe('Ivan Petrov');
    expect(displayName(hidden, 'staff')).toBe('Ivan Petrov');
    expect(displayName(hidden, 'site')).toBe('Ivan P.');
  });

  it('outside the admin area a hidden surname never shows whole, whatever is missing', () => {
    for (const name of ['Ivan', '', undefined]) {
      for (const nickname of ['Vanya', 'Petrov', 'Петров', '', undefined]) {
        expect(displayName({ ...hidden, name, nickname }, 'site')).not.toMatch(
          /Petrov|Петров/,
        );
      }
    }
  });

  it('without a name or a surname the nickname tells who it is, then the part that is known', () => {
    expect(displayName({ ...ivan, surname: ' ' }, 'staff')).toBe('Vanya');
    expect(displayName({ ...ivan, name: '' }, 'site')).toBe('Vanya');
    expect(displayName(person('1', { name: 'Ivan' }), 'staff')).toBe('Ivan');
    expect(displayName(person('1', { surname: 'Petrov' }), 'staff')).toBe(
      'Petrov',
    );
    expect(
      displayName(
        person('1', { surname: 'Petrov', number: 7, surnameHidden: true }),
        'site',
      ),
    ).toBe('Player 7');
  });

  it('nothing is known of the person: a former player by the number, else by the id', () => {
    expect(displayName(person('abcdef', { number: 7 }), 'staff')).toBe(
      'Former player 7',
    );
    expect(displayName(person('abcdef'), 'site')).toBe('Former player cdef');
  });

  it('the first letter of any alphabet, in upper case', () => {
    expect(displayName({ ...hidden, surname: 'ābele' }, 'site')).toBe(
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
    expect(publicNickname({ nickname, surname, surnameHidden: true })).toBe('');
    expect(publicNickname({ nickname, surname })).toBe(nickname.trim());
  });

  it.each([
    ['Wolf', 'Gromov'],
    ['Gromych', 'Gromov'],
    ['Gromov', ''],
    ['Li', 'Lin'],
  ])('"%s" of a person called "%s" stays', (nickname, surname) => {
    expect(publicNickname({ nickname, surname, surnameHidden: true })).toBe(
      nickname,
    );
  });

  it('no nickname is an empty one', () => {
    expect(publicNickname({ surname: 'Gromov' })).toBe('');
  });
});

describe('displayNames: namesakes', () => {
  const names = (people: NamedPerson[], view: NameView = 'staff') =>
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

  it('two hidden surnames with one first letter are namesakes outside the admin area only', () => {
    const other = { ...hidden, id: '2', surname: 'Popov', number: 10 };
    expect(names([hidden, other], 'site')[2]).toBe('Ivan P. #10');
    expect(names([hidden, other])[2]).toBe('Ivan Popov');
  });

  it('a hidden and an open surname stand in one list, each by its own rule', () => {
    const other = { ...ivan, id: '2', surname: 'Popov', number: 10 };
    expect(names([hidden, other], 'site')).toEqual({
      1: 'Ivan P.',
      2: 'Ivan Popov',
    });
  });
});

describe('nameHint: the hint at a name (S10.95)', () => {
  const ivan = { name: 'Ivan', surname: 'Petrov', nickname: 'Vanya' };

  it('all three; a hidden surname is a letter outside the admin area', () => {
    const all = { name: 'Ivan', nickname: 'Vanya', surname: 'Petrov' };
    expect(nameHint(ivan, 'staff')).toEqual(all);
    expect(nameHint(ivan, 'site')).toEqual(all);
    expect(nameHint({ ...ivan, surnameHidden: true }, 'staff')).toEqual(all);
    expect(nameHint({ ...ivan, surnameHidden: true }, 'site')).toEqual({
      name: 'Ivan',
      nickname: 'Vanya',
      surname: 'P.',
    });
  });

  it.each(['Ivan Petrov', 'petrov ivan', 'Иван Петров', 'Ivan', 'Petrov 7'])(
    'the nickname "%s" repeats the name: left out',
    nickname => {
      expect(nameHint({ ...ivan, nickname }, 'staff').nickname).toBe('');
      expect(
        nameHint({ ...ivan, nickname, surnameHidden: true }, 'site').nickname,
      ).toBe('');
    },
  );

  it('without the surname itself its letter is enough, in both views', () => {
    const guest = { name: 'Ivan', surnameLetter: 'П' };
    expect(nameHint(guest, 'site').surname).toBe('П.');
    expect(nameHint(guest, 'staff').surname).toBe('П.');
  });

  it('nothing known: nothing said; a nickname of signs only is kept', () => {
    expect(nameHint({}, 'staff')).toEqual({
      name: '',
      nickname: '',
      surname: '',
    });
    expect(nameHint({ ...ivan, nickname: '007' }, 'staff').nickname).toBe(
      '007',
    );
  });
});

describe('a hidden nickname (S10.218)', () => {
  const said = (person: NamedPerson, view: NameView) => {
    const { name, nickname, surname } = nameHint(person, view);
    return [name, nickname && `«${nickname}»`, surname]
      .filter(Boolean)
      .join(' ');
  };

  it.each([
    [false, false, 'Ivan Petrov', 'Ivan «Vanya» Petrov', 'Vanya'],
    [true, false, 'Ivan Petrov', 'Ivan Petrov', ''],
    [false, true, 'Ivan P.', 'Ivan «Vanya» P.', 'Vanya'],
    [true, true, 'Ivan P.', 'Ivan P.', ''],
  ])(
    'nickname hidden: %s, surname hidden: %s',
    (nicknameHidden, surnameHidden, name, hint, nickname) => {
      const who = { ...ivan, nicknameHidden, surnameHidden };
      expect(displayName(who, 'site')).toBe(name);
      expect(said(who, 'site')).toBe(hint);
      expect(publicNickname(who)).toBe(nickname);
      expect(displayName(who, 'staff')).toBe('Ivan Petrov');
      expect(said(who, 'staff')).toBe('Ivan «Vanya» Petrov');
    },
  );

  it('never stands for a missing name on the site', () => {
    const who = { ...ivan, nicknameHidden: true };
    expect(displayName({ ...who, surname: '' }, 'site')).toBe('Ivan');
    expect(displayName({ ...who, name: '' }, 'site')).toBe('Petrov');
    expect(displayName({ ...who, name: '', surname: '' }, 'site')).toBe(
      'Player 7',
    );
    expect(displayName({ ...who, name: '', surname: '' }, 'staff')).toBe(
      'Vanya',
    );
  });
});

describe('hintAdds: does the hint say more than the page (S10.244)', () => {
  const ivan = { name: 'Ivan', surname: 'Petrov', nickname: 'Vanya' };
  const noNickname = { ...ivan, nickname: '' };

  it('a nickname is news', () => {
    expect(hintAdds(nameHint(ivan, 'site'), 'Ivan Petrov')).toBe(true);
  });

  it.each(['Ivan Petrov', 'Petrov Ivan', 'Ivan Petrov #7', 'Иван Петров'])(
    'without a nickname "%s" already says all',
    shown => {
      expect(hintAdds(nameHint(noNickname, 'site'), shown)).toBe(false);
    },
  );

  it('the hidden surname is a letter on the page and in the hint', () => {
    const hint = nameHint({ ...noNickname, surnameHidden: true }, 'site');
    expect(hintAdds(hint, 'Ivan P.')).toBe(false);
  });

  it('the page shows less than the hint knows: a letter, a nickname', () => {
    const hint = nameHint({ ...noNickname, surnameHidden: true }, 'staff');
    expect(hintAdds(hint, 'Ivan P.')).toBe(true);
    expect(hintAdds(nameHint(ivan, 'staff'), 'Vanya')).toBe(true);
  });

  it('nothing is known: nothing to add', () => {
    expect(hintAdds(nameHint({}, 'site'), 'Player 7')).toBe(false);
  });
});
