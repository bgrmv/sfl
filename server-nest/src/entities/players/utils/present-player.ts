import { createHash } from 'node:crypto';
import { isNewcomer } from '@sfl/domain';

type PlayerLike = { toJSON?: () => any; user?: any } & Record<string, any>;

/**
 * The picture of a person without one of their own (S10.30): Gravatar by the SHA-256 of the
 * trimmed lower-case email, as Gravatar asks; `d=404` lets the client fall back to initials.
 * The email itself never leaves the server.
 */
function gravatarOf(user: { avatar?: string; email?: string }, photo?: string) {
  const email = user.email?.trim().toLowerCase();
  // Below the photo an admin chose: nobody chose the Gravatar here (S15.4)
  if (user.avatar || photo || !email) return {};
  const hash = createHash('sha256').update(email).digest('hex');
  return { gravatar: `https://gravatar.com/avatar/${hash}?s=96&d=404` };
}

/**
 * The mark «New» (S10.46), only on a player read with the statistics. Counted here because the
 * first year in the league is for the staff alone; nobody else is told why a player is not new.
 */
export function newcomerMark(player: PlayerLike): { newcomer?: true } {
  const games = Number(player.metadata?.byCareer?.totalGames ?? 0);
  return isNewcomer({ games, startYear: player.startYear }, new Date())
    ? { newcomer: true }
    : {};
}

/** What anyone may see about the person behind a player (S8.10). */
const publicUser = (user: any, photo?: string, signedIn = false) =>
  user && typeof user === 'object'
    ? {
        name: user.name,
        // The nickname is of the person and public (S10.155)
        nickname: user.nickname,
        avatar: user.avatar,
        ...gravatarOf(user, photo),
        // The ribbon is public; the archive only for the lists of the signed-in (S8.32)
        ...(user.deceased ? { deceased: true } : {}),
        ...(signedIn && user.archived ? { archived: true } : {}),
      }
    : user;

/**
 * Public requests get no email, surname, user id, note or first year (the birth date and country are
 * stored but removed for everybody, S3.33); who keeps players gets the full record (the
 * edit and details screens need it). The card of one player adds the birth date for him
 * (`birthDate`, `1991-03-02`; the user schema removes it from every JSON, S10.106). The password and roles are removed by the user schema for everybody.
 */
export function presentPlayer<T extends PlayerLike>(
  player: T,
  admin: boolean,
  birthDate?: string,
  signedIn = admin,
) {
  const json = typeof player.toJSON === 'function' ? player.toJSON() : player;

  if (!admin) {
    const rest = { ...json };
    delete rest.note;
    delete rest.startYear;
    return { ...rest, user: publicUser(json.user, json.photo, signedIn) };
  }
  if (!json.user || typeof json.user !== 'object') return json;
  return {
    ...json,
    user: {
      ...json.user,
      ...gravatarOf(json.user, json.photo),
      ...(birthDate ? { birthDate } : {}),
    },
  };
}
