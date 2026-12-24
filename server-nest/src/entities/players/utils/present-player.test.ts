import { createHash } from 'node:crypto';
import { presentPlayer } from './present-player';

const hash = (email: string) =>
  createHash('sha256').update(email).digest('hex');

const player = (user: Record<string, unknown>) => ({
  id: 'p1',
  nickname: 'Vanya',
  note: 'staff only',
  user: { id: 'u1', surname: 'Petrov', ...user },
});

describe('presentPlayer: the picture of a person by the hash of the email (S10.30)', () => {
  it('a guest gets a Gravatar link made from the trimmed lower-case email, never the email', () => {
    const shown = presentPlayer(
      player({ name: 'Ivan', email: ' Ivan@Example.com ' }),
      false,
    );
    expect(shown.user).toEqual({
      name: 'Ivan',
      gravatar: `https://gravatar.com/avatar/${hash('ivan@example.com')}?s=96&d=404`,
    });
    expect(JSON.stringify(shown)).not.toContain('example.com');
  });

  it('no link when the person has a picture already or no email', () => {
    expect(
      presentPlayer(player({ avatar: 'https://pic', email: 'a@b.c' }), false)
        .user,
    ).toEqual({ avatar: 'https://pic' });
    expect(presentPlayer(player({ name: 'Ivan' }), false).user).toEqual({
      name: 'Ivan',
    });
  });

  it('who keeps players gets the link too, with the full record', () => {
    const shown = presentPlayer(player({ email: 'a@b.c' }), true);
    expect(shown.user).toMatchObject({
      email: 'a@b.c',
      gravatar: expect.stringContaining(hash('a@b.c')),
    });
  });
});

describe('presentPlayer: the nickname of the person (S10.155)', () => {
  it('a guest gets the nickname of the user: it is public, like the nickname of a player', () => {
    expect(
      presentPlayer(player({ name: 'Ivan', nickname: 'Vanya' }), false).user,
    ).toEqual({ name: 'Ivan', nickname: 'Vanya' });
  });
});
