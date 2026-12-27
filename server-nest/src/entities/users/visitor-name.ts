import { displayName, publicNickname } from '@sfl/domain';

/** The name of an account that is gone (S10.92, S10.132). */
export const FORMER_USER = 'Former user';

/** What a query of accounts must read to name a person: without the last one a hidden surname would show. */
export const PERSON_NAME_FIELDS = 'name surname nickname surnameHidden';

export interface PersonNameFields {
  name?: string | null;
  surname?: string | null;
  nickname?: string | null;
  surnameHidden?: boolean | null;
}

/** Field by field: a Mongoose document has none of them of its own to spread. */
const named = ({
  name,
  surname,
  nickname,
  surnameHidden,
}: PersonNameFields) => ({
  id: '',
  name,
  surname,
  nickname,
  surnameHidden,
});

/**
 * The name of an account everybody may read (S10.95): "Anna Ozola", or "Anna O." when the person
 * hid the surname (S10.168), for the comments, the stories and the fans. An account with nothing to
 * show but a hidden surname, or with nothing at all, is a former user.
 */
export const visitorName = (person: PersonNameFields): string =>
  person.name?.trim() ||
  publicNickname(person) ||
  (!person.surnameHidden && person.surname?.trim())
    ? displayName(named(person), 'site')
    : FORMER_USER;

/** The same account in the admin area: "Anna Ozola". */
export const staffName = (person: PersonNameFields): string =>
  person.name?.trim() || person.surname?.trim() || person.nickname?.trim()
    ? displayName(named(person), 'staff')
    : FORMER_USER;
