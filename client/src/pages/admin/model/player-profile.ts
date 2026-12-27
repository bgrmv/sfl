import {
  adminNameOf,
  adminNicknameUnder,
  isArchived,
  isDeceased,
  lettersOf,
  personParts,
  pictureOf,
  ratingOf,
  seasonMetadata,
  type PersonParts,
  type PlayerLike,
} from '@entities/player';
import type { RatingSystemName } from '@shared/store/rating-system.store';
import { hiddenNames } from './hidden-names';

/** The fields of Add player and of the card of a player, as text (S10.106). */
export interface PlayerProfileFields {
  nickname: string;
  number: string;
  name: string;
  surname: string;
  /** The person asked not to show the surname on the site (S10.168). */
  surnameHidden: boolean;
  nicknameHidden: boolean;
  birthDate: string;
  note: string;
  /** The usual position: the draft starts from it, the game may say another (S10.184). */
  position: string;
  positionDetail: string;
  /** The first calendar year in the league (S10.184). */
  startYear: string;
}

export const EMPTY_PROFILE: PlayerProfileFields = {
  nickname: '',
  number: '',
  name: '',
  surname: '',
  surnameHidden: false,
  nicknameHidden: false,
  birthDate: '',
  note: '',
  position: '',
  positionDetail: '',
  startYear: '',
};

interface PlayerWithPerson {
  number?: number;
  note?: string;
  position?: string | null;
  positionDetail?: string | null;
  startYear?: number;
  user?:
    | {
        name?: string;
        surname?: string;
        surnameHidden?: boolean;
        nicknameHidden?: boolean;
        nickname?: string;
        birthDate?: string;
      }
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
    surnameHidden: !!user.surnameHidden,
    nicknameHidden: !!user.nicknameHidden,
    birthDate: user.birthDate ?? '',
    note: player.note ?? '',
    position: player.position ?? '',
    positionDetail: player.positionDetail ?? '',
    startYear: player.startYear ? String(player.startYear) : '',
  };
}

const trimmed = (f: PlayerProfileFields) => ({
  nickname: f.nickname.trim(),
  number: f.number.trim(),
  name: f.name.trim(),
  surname: f.surname.trim(),
  surnameHidden: f.surnameHidden,
  nicknameHidden: f.nicknameHidden,
  birthDate: f.birthDate.trim(),
  note: f.note.trim(),
  position: f.position,
  positionDetail: f.positionDetail,
  startYear: f.startYear.trim(),
});

/** `POST /players`: the player and the person; an empty field is not sent. */
export function createBodyOf(fields: PlayerProfileFields) {
  const f = trimmed(fields);
  return {
    ...(f.nickname ? { nickname: f.nickname } : {}),
    ...(f.number ? { number: Number(f.number) } : {}),
    ...(f.note ? { note: f.note } : {}),
    ...(f.position ? { position: f.position } : {}),
    ...(f.positionDetail ? { positionDetail: f.positionDetail } : {}),
    ...(f.startYear ? { startYear: Number(f.startYear) } : {}),
    user: {
      name: f.name,
      surname: f.surname,
      ...(f.surnameHidden ? { surnameHidden: true } : {}),
      ...(f.nicknameHidden ? { nicknameHidden: true } : {}),
      ...(f.birthDate ? { birthDate: f.birthDate } : {}),
    },
  };
}

/**
 * `PATCH /players/:id`: every field, so a field emptied is cleared: `null` for the nickname, the birth
 * date, the number, the position and the first year (S10.184).
 */
export function patchBodyOf(fields: PlayerProfileFields) {
  const f = trimmed(fields);
  return {
    nickname: f.nickname || null,
    number: f.number ? Number(f.number) : null,
    note: f.note,
    position: f.position || null,
    positionDetail: f.positionDetail || null,
    startYear: f.startYear ? Number(f.startYear) : null,
    user: {
      name: f.name,
      surname: f.surname,
      surnameHidden: f.surnameHidden,
      nicknameHidden: f.nicknameHidden,
      birthDate: f.birthDate || null,
    },
  };
}

/** One row of the players of the admin: who he is and his numbers in the season. */
export interface AdminPlayerRow {
  id: string;
  name: string;
  /** Under the name, see `adminNicknameUnder`. */
  nickname: string;
  no: number | null;
  /** The name, the nickname and the surname of the person, for `sfl-person-name` (S10.154). */
  who: PersonParts;
  /** What the site does not show of him, in words (S10.218). */
  hidden: string;
  picture: string | null;
  /** Shown without a picture (S13.10). */
  letters: string;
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
      name: adminNameOf(p),
      nickname: adminNicknameUnder(p),
      no: p.number ?? null,
      who: personParts(p),
      hidden: typeof p.user === 'object' ? hiddenNames(p.user) : '',
      picture: pictureOf(p),
      letters: lettersOf(p),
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
