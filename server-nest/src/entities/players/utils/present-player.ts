type PlayerLike = { toJSON?: () => any; user?: any } & Record<string, any>;

/** What anyone may see about the person behind a player (S8.10). */
const publicUser = (user: any) =>
  user && typeof user === 'object'
    ? { name: user.name, avatar: user.avatar }
    : user;

/**
 * Public requests get no email, surname, user id or note (the birth date and country are
 * stored but removed for everybody, S3.33); who keeps players gets the full record (the
 * edit and details screens need it). The card of one player adds the birth date for him
 * (`birthDate`, `1991-03-02`; the user schema removes it from every JSON, S10.106). The password and roles are removed by the user schema for everybody.
 */
export function presentPlayer<T extends PlayerLike>(
  player: T,
  admin: boolean,
  birthDate?: string,
) {
  const json = typeof player.toJSON === 'function' ? player.toJSON() : player;

  if (!admin) {
    const rest = { ...json };
    delete rest.note;
    return { ...rest, user: publicUser(json.user) };
  }
  return birthDate && json.user && typeof json.user === 'object'
    ? { ...json, user: { ...json.user, birthDate } }
    : json;
}
