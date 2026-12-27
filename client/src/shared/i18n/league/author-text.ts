import { LEAGUE_TEXTS } from '.';

/** What the server signs the words of a deleted account with (S10.92). */
const FORMER_USER = 'Former user'; // i18n-same

/** The name under a comment or a story, in the language of the page: people's names stay as they are. */
export const authorText = (name: string): string =>
  name === FORMER_USER ? LEAGUE_TEXTS().formerUser : name;
