import type { KnownPerson } from '@sfl/domain';
import {
  adminNameOf,
  adminNickname,
  isArchived,
  isDeceased,
  lettersOf,
  personParts,
  pictureOf,
  type PlayerLike,
} from '@entities/player';

/** A player of the league as the check of doubles sees him (S10.46). */
export interface LeaguePerson extends KnownPerson {
  /** «Ivan Petrov»: people are called so in the admin area (S10.95). */
  shown: string;
  name: string;
  surname: string;
  number: number | null;
  picture: string | null;
  /** Shown without a picture (S13.10). */
  letters: string;
  /** The account to bring back from the archive. */
  accountId: string | null;
  archived: boolean;
  deceased: boolean;
}

export const knownPeople = (players: readonly PlayerLike[]): LeaguePerson[] =>
  players.map(p => {
    const { name, surname } = personParts(p);
    const user = p.user as { id?: string } | string | undefined;
    return {
      id: p.id,
      shown: adminNameOf(p),
      nickname: adminNickname(p),
      name,
      surname,
      number: p.number ?? null,
      picture: pictureOf(p),
      letters: lettersOf(p),
      accountId: (typeof user === 'object' ? user.id : user) ?? null,
      archived: isArchived(p),
      deceased: isDeceased(p),
    };
  });
