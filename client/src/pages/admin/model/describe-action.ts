const NOUNS: [prefix: string, noun: string][] = [
  ['/rest/games', 'a game'],
  ['/rest/players/recalculations', 'statistics'],
  ['/rest/players', 'a player'],
  ['/rest/tags', 'a tag'],
  ['/rest/media', 'a photo'],
  ['/rest/comments', 'a comment'],
  ['/rest/teams', 'a team'],
  ['/rest/roles', 'a role'],
  ['/rest/users', 'a user'],
  ['/rest/migrations', 'data'],
  ['/rest/backups', 'a database dump'],
  ['/rest/seasons', 'a season'],
];

/**
 * A line of the action log in words: "created a game", "approved or rejected a
 * comment". The route is the pattern the server logged, never an id.
 */
export function describeAction(method: string, route: string): string {
  const noun = NOUNS.find(([prefix]) => route.startsWith(prefix))?.[1];
  if (!noun) return `${method} ${route}`;

  if (route.startsWith('/rest/seasons')) {
    if (route.endsWith('/reopen')) return 'opened a closed season again';
    if (route.endsWith('/closing')) return 'closed a season';
    return 'did a task of the closing of a season';
  }
  if (route === '/rest/backups/:name/file') {
    return 'downloaded a database dump';
  }
  if (route.endsWith('/anonymize')) return `anonymized ${noun}`;
  if (route.includes('/recalculations')) return 'recalculated statistics';
  if (route.endsWith('/google')) return 'reset a Google account';
  if (route.endsWith('/state')) return `changed the state of ${noun}`;
  // Nobody is deleted from the league (S8.32)
  if (method === 'DELETE' && route === '/rest/players/:id') {
    return `archived ${noun}`;
  }
  if (route.endsWith('/unblock')) return `unblocked ${noun}`;
  if (route.endsWith('/block')) return `blocked ${noun}`;
  if (route.startsWith('/rest/comments') && method === 'PATCH') {
    return 'moderated a comment';
  }

  switch (method) {
    case 'POST':
      return `created ${noun}`;
    case 'PUT':
    case 'PATCH':
      return `changed ${noun}`;
    case 'DELETE':
      return `deleted ${noun}`;
    default:
      return `${method} ${route}`;
  }
}
