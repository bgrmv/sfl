import { isNewcomer, publicNickname } from '@sfl/domain';

import type { PlayerNames } from './player-names';

type PlayerLike = { toJSON?: () => any; user?: any } & Record<string, any>;

/**
 * The first letters of the name and the surname, for a person without a picture (S13.10). Only the
 * letters are public when the surname is hidden. Without one of the two there are none.
 */
function initialsOf(user: { name?: string; surname?: string }) {
  const letters = [user.name, user.surname].map(
    part => [...(part?.trim() ?? '')][0],
  );
  return letters.every(Boolean)
    ? { initials: letters.join('').toUpperCase() }
    : {};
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

/** Who reads a player: each of the lower ones may read what the ones above may. */
export type PlayerReader =
  | 'guest'
  | 'user'
  /** Opens the admin area, where people are called by the whole name (S10.95). */
  | 'staff'
  /** Keeps players: the full record. */
  | 'keeper';

/** What a reader without the right to keep players sees of the person behind one (S8.10). */
const shownUser = (user: any, reader: PlayerReader) => {
  if (!user || typeof user !== 'object') return user;
  // Hidden by the person: only who opens the admin area is told it, with the mark (S10.168, S10.218)
  const hidden = reader !== 'staff' && user.surnameHidden;
  const nickname = reader === 'staff' ? user.nickname : publicNickname(user);
  return {
    name: user.name,
    ...(user.surname && !hidden ? { surname: user.surname } : {}),
    ...(user.surnameHidden && !hidden ? { surnameHidden: true } : {}),
    // The nickname is of the person and public (S10.155), unless it is hidden or says the hidden surname
    ...(nickname ? { nickname } : {}),
    ...(user.nicknameHidden && reader === 'staff'
      ? { nicknameHidden: true }
      : {}),
    avatar: user.avatar,
    ...initialsOf(user),
    // The ribbon is public; the archive only for the lists of the signed-in (S8.32)
    ...(user.deceased ? { deceased: true } : {}),
    ...(reader !== 'guest' && user.archived ? { archived: true } : {}),
  };
};

/**
 * `names`: of `playerNames`; the whole one goes to who opens the admin area only.
 * Public requests get no email, hidden surname or nickname, user id, note or first year (the birth date and country are
 * stored but removed for everybody, S3.33); who keeps players gets the full record (the
 * edit and details screens need it). The card of one player adds the birth date for him
 * (`birthDate`, `1991-03-02`; the user schema removes it from every JSON, S10.106). The password and roles are removed by the user schema for everybody.
 */
export function presentPlayer<T extends PlayerLike>(
  player: T,
  names: PlayerNames | undefined,
  reader: PlayerReader,
  birthDate?: string,
) {
  const json = {
    ...(typeof player.toJSON === 'function' ? player.toJSON() : player),
    // `names` lacks a player only when he was made after they were read
    displayName: names?.displayName ?? '',
    ...(reader === 'staff' || reader === 'keeper'
      ? { wholeName: names?.wholeName ?? '' }
      : {}),
  };

  if (reader !== 'keeper') {
    const rest = { ...json };
    delete rest.note;
    delete rest.startYear;
    return { ...rest, user: shownUser(json.user, reader) };
  }
  if (!json.user || typeof json.user !== 'object') return json;
  return {
    ...json,
    user: {
      ...json.user,
      ...initialsOf(json.user),
      ...(birthDate ? { birthDate } : {}),
    },
  };
}
