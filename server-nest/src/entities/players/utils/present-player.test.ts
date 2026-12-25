import { createHash } from 'node:crypto';
import { presentPlayer } from './present-player';

const names = { displayName: 'Ivan P.', shortName: 'Ivan P.' };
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
      presentPlayer(
        player({ avatar: 'https://pic', email: 'a@b.c' }),
        names,
        false,
      ).user,
    ).toEqual({ avatar: 'https://pic' });
    expect(presentPlayer(player({ name: 'Ivan' }), names, false).user).toEqual({
      name: 'Ivan',
    });
  });

  it('who keeps players gets the link too, with the full record', () => {
    const shown = presentPlayer(player({ email: 'a@b.c' }), names, true);
    expect(shown.user).toMatchObject({
      email: 'a@b.c',
      gravatar: expect.stringContaining(hash('a@b.c')),
    });
  });
});

describe('presentPlayer: the nickname of the person (S10.155)', () => {
  it('a guest gets the nickname of the user: it is public', () => {
    expect(
      presentPlayer(player({ name: 'Ivan', nickname: 'Vanya' }), names, false)
        .user,
    ).toEqual({ name: 'Ivan', nickname: 'Vanya' });
  });
});

describe('presentPlayer: the names (S10.95)', () => {
  it('the names come ready; the surname itself only for the signed-in', () => {
    const guest = presentPlayer(player({ name: 'Ivan' }), names, false);
    expect(guest).toMatchObject(names);
    expect(JSON.stringify(guest)).not.toContain('Petrov');
    const signedIn = presentPlayer(
      player({ name: 'Ivan' }),
      names,
      false,
      undefined,
      true,
    );
    expect(signedIn.user).toEqual({ name: 'Ivan', surname: 'Petrov' });
  });
});
