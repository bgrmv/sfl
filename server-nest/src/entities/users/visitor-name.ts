import { displayName, publicNickname } from '@sfl/domain';

import { FORMER_USER } from './story-authors';

interface Person {
  name?: string | null;
  surname?: string | null;
  nickname?: string | null;
}

/**
 * The name of an account everybody may read (S10.95): "Anna O.", for the comments and the fans.
 * An account with nothing to show but a surname, or with nothing at all, is a former user.
 */
export const visitorName = ({ name, surname, nickname }: Person): string =>
  name?.trim() || publicNickname({ surname, nickname })
    ? displayName({ id: '', name, surname, nickname }, 'initial')
    : FORMER_USER;

/** The same account in the admin area: "Anna Ozola". */
export const staffName = ({ name, surname, nickname }: Person): string =>
  name?.trim() || surname?.trim() || nickname?.trim()
    ? displayName({ id: '', name, surname, nickname }, 'whole')
    : FORMER_USER;
