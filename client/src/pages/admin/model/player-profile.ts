import {
  nicknameUnder,
  personOf,
  isArchived,
  isDeceased,
  personParts,
  pictureOf,
  ratingOf,
  seasonMetadata,
  type PersonParts,
  type PlayerLike,
} from '@entities/player';
import type { RatingSystemName } from '@shared/store/rating-system.store';

/** The fields of Add player and of the card of a player, as text (S10.106). */
export interface PlayerProfileFields {
  nickname: string;
  number: string;
  name: string;
  surname: string;
  birthDate: string;
  note: string;
}

export const EMPTY_PROFILE: PlayerProfileFields = {
  nickname: '',
  number: '',
  name: '',
  surname: '',
  birthDate: '',
  note: '',
};

interface PlayerWithPerson {
  number?: number;
  note?: string;
  user?:
    | { name?: string; surname?: string; nickname?: string; birthDate?: string }
    | string;
}

/** The fields of a saved player: the person gives the name, the surname, the nickname and the birth date. */
export function profileOf(player: PlayerWithPerson): PlayerProfileFields {
  const user = typeof player.user === 'object' ? player.user : {};
  return {
    nickname: user.nickname ?? '',
    number: player.number ? String(player.number) : '',
    name: user.name ?? '',
    surname: user.surname ?? '',
    birthDate: user.birthDate ?? '',
    note: player.note ?? '',
  };
}

const trimmed = (f: PlayerProfileFields) => ({
  nickname: f.nickname.trim(),
  number: f.number.trim(),
  name: f.name.trim(),
  surname: f.surname.trim(),
  birthDate: f.birthDate.trim(),
  note: f.note.trim(),
});

/** `POST /players`: the player and the person; an empty field is not sent. */
export function createBodyOf(fields: PlayerProfileFields) {
  const f = trimmed(fields);
  return {
    nickname: f.nickname,
    ...(f.number ? { number: Number(f.number) } : {}),
    ...(f.note ? { note: f.note } : {}),
    user: {
      name: f.name,
      surname: f.surname,
      ...(f.birthDate ? { birthDate: f.birthDate } : {}),
    },
  };
}

/**
 * `PATCH /players/:id`: every field, so a field emptied is cleared; an emptied birth date
 * is `null` (the server clears it), an emptied number is not sent (a player keeps one).
 */
export function patchBodyOf(fields: PlayerProfileFields) {
  const f = trimmed(fields);
  return {
    nickname: f.nickname,
    ...(f.number ? { number: Number(f.number) } : {}),
    note: f.note,
    user: {
      name: f.name,
      surname: f.surname,
      birthDate: f.birthDate || null,
    },
  };
}

/** One row of the players of the admin: who he is and his numbers in the season. */
export interface AdminPlayerRow {
  id: string;
  name: string;
  /** Under the name, see `nicknameUnder`. */
  nickname: string;
  no: number | null;
  person: string;
  /** The name, the nickname and the surname of the person, for `sfl-person-name` (S10.154). */
  who: PersonParts;
  picture: string | null;
  /** The states of the account (S8.32). */
  deceased: boolean;
  archived: boolean;
  note: string;
  games: number;
  goals: number;
  assists: number;
  mvp: number;
  pts: number;
}

/** Every player, with zeros in a season he did not play; the person and the note for the staff. */
export function adminPlayerRows(
  players: readonly (PlayerLike & PlayerWithPerson)[],
  season: number,
  system: RatingSystemName,
): AdminPlayerRow[] {
  return players.map(p => {
    const m = seasonMetadata(p, String(season));
    return {
      id: p.id,
      name: p.displayName,
      nickname: nicknameUnder(p),
      no: p.number ?? null,
      person: personOf(p),
      who: personParts(p),
      picture: pictureOf(p),
      deceased: isDeceased(p),
      archived: isArchived(p),
      note: p.note ?? '',
      games: m?.totalGames ?? 0,
      goals: m?.totalGoals ?? 0,
      assists: m?.totalAssists ?? 0,
      mvp: m?.totalMvp ?? 0,
      pts: m ? ratingOf(m, system).totalPoints : 0,
    };
  });
}
