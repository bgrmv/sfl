import type { KnownPerson } from '@sfl/domain';
import {
  isArchived,
  isDeceased,
  personParts,
  type PlayerLike,
} from '@entities/player';

/** A player of the league as the check of doubles sees him (S10.46). */
export interface LeaguePerson extends KnownPerson {
  name: string;
  surname: string;
  number: number | null;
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
      nickname: p.nickname,
      name,
      surname,
      number: p.number ?? null,
      accountId: (typeof user === 'object' ? user.id : user) ?? null,
      archived: isArchived(p),
      deceased: isDeceased(p),
    };
  });
