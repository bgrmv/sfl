import { createHash } from 'node:crypto';
import { presentPlayer } from './present-player';

const names = { displayName: 'Ivan P.', wholeName: 'Ivan Petrov' };
const hash = (email: string) =>
  createHash('sha256').update(email).digest('hex');

const player = (user: Record<string, unknown>) => ({
  id: 'p1',
  note: 'staff only',
  user: { id: 'u1', surname: 'Petrov', ...user },
});

describe('presentPlayer: the picture of a person by the hash of the email (S10.30)', () => {
  it('a guest gets a Gravatar link made from the trimmed lower-case email, never the email', () => {
    const shown = presentPlayer(
      player({ name: 'Ivan', email: ' Ivan@Example.com ' }),
      names,
      'guest',
    );
    expect(shown.user).toEqual({
      name: 'Ivan',
      gravatar: `https://gravatar.com/avatar/${hash('ivan@example.com')}?s=96&d=404`,
    });
    expect(JSON.stringify(shown)).not.toContain('example.com');
  });

  it('no link when the person has a picture already or no email', () => {
    expect(
      presentPlayer(
        player({ avatar: 'https://pic', email: 'a@b.c' }),
        names,
        'guest',
      ).user,
    ).toEqual({ avatar: 'https://pic' });
    expect(
      presentPlayer(player({ name: 'Ivan' }), names, 'guest').user,
    ).toEqual({
      name: 'Ivan',
    });
  });

  it('who keeps players gets the link too, with the full record', () => {
    const shown = presentPlayer(player({ email: 'a@b.c' }), names, 'keeper');
    expect(shown.user).toMatchObject({
      email: 'a@b.c',
      gravatar: expect.stringContaining(hash('a@b.c')),
    });
  });
});

describe('presentPlayer: the nickname of the person (S10.155)', () => {
  it('a guest gets the nickname of the user: it is public', () => {
    expect(
      presentPlayer(player({ name: 'Ivan', nickname: 'Vanya' }), names, 'guest')
        .user,
    ).toEqual({ name: 'Ivan', nickname: 'Vanya' });
  });
});

describe('presentPlayer: the surname stays in the admin area (S10.95)', () => {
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
      user: { name: 'Ivan', surname: 'Petrov', nickname: 'Petrov' },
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
