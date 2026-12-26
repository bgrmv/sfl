import { presentPlayer } from './present-player';

const player = (user: Record<string, unknown>) => ({
  id: 'p1',
  nickname: 'Vanya',
  note: 'staff only',
  user: { id: 'u1', surname: 'Petrov', ...user },
});

describe('presentPlayer: the picture of a person (S13.10)', () => {
  it('a guest gets the listed fields only', () => {
    const shown = presentPlayer(
      player({ name: 'Ivan', email: 'ivan@example.com' }),
      false,
    );
    expect(shown.user).toEqual({ name: 'Ivan', initials: 'IP' });
  });

  it('the picture the person has is shown', () => {
    expect(
      presentPlayer(player({ avatar: 'avatars/key', email: 'a@b.c' }), false)
        .user,
    ).toEqual({ avatar: 'avatars/key' });
  });

  it.each([
    ['name and surname', { name: ' иван ', surname: 'петров' }, 'ИП'],
    ['no surname', { name: 'Ivan', surname: '' }, undefined],
    ['no name', { name: undefined, surname: 'Petrov' }, undefined],
  ])('the letters shown without a picture: %s', (_case, user, letters) => {
    for (const admin of [false, true])
      expect(presentPlayer(player(user), admin).user.initials).toBe(letters);
    expect(JSON.stringify(presentPlayer(player(user), false))).not.toMatch(
      /petrov|петров/i,
    );
  });

  it('who keeps players gets the record as it is stored', () => {
    const shown = presentPlayer(player({ email: 'a@b.c' }), true);
    expect(shown.user).toEqual({ id: 'u1', surname: 'Petrov', email: 'a@b.c' });
  });
});

describe('presentPlayer: the nickname of the person (S10.155)', () => {
  it('a guest gets the nickname of the user: it is public, like the nickname of a player', () => {
    expect(
      presentPlayer(player({ name: 'Ivan', nickname: 'Vanya' }), false).user,
    ).toEqual({ name: 'Ivan', initials: 'IP', nickname: 'Vanya' });
  });
});
