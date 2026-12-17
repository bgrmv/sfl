type PlayerLike = { toJSON?: () => any; user?: any } & Record<string, any>;

/** What anyone may see about the person behind a player (S8.10). */
const publicUser = (user: any) =>
  user && typeof user === 'object'
    ? { name: user.name, avatar: user.avatar }
    : user;

/**
 * Public requests get no email, surname or user id (the birth date and country are stored but removed for everybody, S3.33); an ADMIN gets the full
 * record (the edit and details screens need it). The password and roles are
 * removed by the user schema for everybody.
 */
export function presentPlayer<T extends PlayerLike>(player: T, admin: boolean) {
  const json = typeof player.toJSON === 'function' ? player.toJSON() : player;

  return admin ? json : { ...json, user: publicUser(json.user) };
}
