import { presentPlayer } from './present-player';

/** The names of a person who hid the surname. */
const names = { displayName: 'Ivan P.', wholeName: 'Ivan Petrov' };

const player = (user: Record<string, unknown>) => ({
  id: 'p1',
  note: 'staff only',
  user: { id: 'u1', surname: 'Petrov', surnameHidden: true, ...user },
});

describe('presentPlayer: the picture of a person (S13.10)', () => {
  it('a guest gets the listed fields only', () => {
    const shown = presentPlayer(
      player({ name: 'Ivan', email: 'ivan@example.com' }),
      names,
      'guest',
    );
    expect(shown.user).toEqual({ name: 'Ivan', initials: 'IP' });
  });

  it('the picture the person has is shown', () => {
    expect(
      presentPlayer(
        player({ avatar: 'avatars/key', email: 'a@b.c' }),
        names,
        'guest',
      ).user,
    ).toEqual({ avatar: 'avatars/key' });
  });

  it.each([
    ['name and surname', { name: ' иван ', surname: 'петров' }, 'ИП'],
    ['no surname', { name: 'Ivan', surname: '' }, undefined],
    ['no name', { name: undefined, surname: 'Petrov' }, undefined],
  ])('the letters shown without a picture: %s', (_case, user, letters) => {
    for (const reader of ['guest', 'user', 'staff', 'keeper'] as const)
      expect(presentPlayer(player(user), names, reader).user.initials).toBe(
        letters,
      );
    expect(
      JSON.stringify(presentPlayer(player(user), names, 'guest')),
    ).not.toMatch(/petrov|петров/i);
  });

  it('who keeps players gets the record as it is stored', () => {
    const shown = presentPlayer(player({ email: 'a@b.c' }), names, 'keeper');
    expect(shown.user).toEqual({
      id: 'u1',
      surname: 'Petrov',
      surnameHidden: true,
      email: 'a@b.c',
    });
  });
});

describe('presentPlayer: the nickname of the person (S10.155)', () => {
  it('a guest gets the nickname of the user: it is public', () => {
    expect(
      presentPlayer(player({ name: 'Ivan', nickname: 'Vanya' }), names, 'guest')
        .user,
    ).toEqual({ name: 'Ivan', initials: 'IP', nickname: 'Vanya' });
  });
});

describe('presentPlayer: a hidden surname stays in the admin area (S10.95, S10.168)', () => {
  const ivan = () => player({ name: 'Ivan', nickname: 'Petrov' });

  it.each(['guest', 'user'] as const)(
    'a %s gets no surname, not even as a nickname',
    reader => {
      const shown = presentPlayer(ivan(), names, reader);
      expect(shown.displayName).toBe('Ivan P.');
      expect(JSON.stringify(shown)).not.toContain('Petrov');
    },
  );

  it('who opens the admin area gets the whole name and the nickname, nothing else', () => {
    expect(presentPlayer(ivan(), names, 'staff')).toEqual({
      id: 'p1',
      ...names,
      user: {
        name: 'Ivan',
        surname: 'Petrov',
        surnameHidden: true,
        nickname: 'Petrov',
        initials: 'IP',
      },
    });
  });

  it.each([undefined, false])('an open surname is for a guest too', hidden => {
    expect(
      presentPlayer(
        player({ name: 'Ivan', nickname: 'Petrov', surnameHidden: hidden }),
        names,
        'guest',
      ).user,
    ).toEqual({
      name: 'Ivan',
      surname: 'Petrov',
      nickname: 'Petrov',
      initials: 'IP',
    });
  });

  it('who keeps players gets the full record', () => {
    expect(presentPlayer(ivan(), names, 'keeper')).toMatchObject({
      ...names,
      note: 'staff only',
      user: { id: 'u1', surname: 'Petrov', nickname: 'Petrov' },
    });
  });
});
