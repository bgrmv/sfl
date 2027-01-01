/**
 * Everything the site keeps in the browser of a visitor (S8.16, ADR 0039). The privacy page shows
 * this list, docs/cookies.md repeats it, and `pnpm check` compares both with the code and the
 * built client (scripts/browser-storage.mjs): a new key without a record fails.
 */
export interface StoredItem {
  readonly key: string;
  readonly place: 'cookie' | 'localStorage' | 'sessionStorage';
  /** `necessary`: a thing the person asked for cannot work without it; `preference`: a choice they made. */
  readonly kind: 'necessary' | 'preference';
  /** Who gets it. */
  readonly who: 'everyone' | 'signing in' | 'staff';
  readonly what: string;
  readonly until: string;
}

const CLEARED = 'until you clear the data of the site';

export const BROWSER_STORAGE: readonly StoredItem[] = [
  {
    key: 'refreshToken',
    place: 'cookie',
    kind: 'necessary',
    who: 'signing in',
    what: 'Keeps you signed in. Scripts of the page cannot read it.',
    until:
      '30 days after you sign in, for the staff 1 day after the last visit, or until you sign out',
  },
  {
    key: 'oauthState',
    place: 'cookie',
    kind: 'necessary',
    who: 'signing in',
    what: 'Protects the way to the sign-in page of Google and back.',
    until: 'until you are back, at most 10 minutes',
  },
  {
    key: 'registration',
    place: 'cookie',
    kind: 'necessary',
    who: 'signing in',
    what: 'Connects the registration form with your answer from Google.',
    until: 'until you send the form, at most 15 minutes',
  },
  {
    key: 'sfl.theme',
    place: 'localStorage',
    kind: 'preference',
    who: 'everyone',
    what: 'The light or dark theme you chose.',
    until: CLEARED,
  },
  {
    key: 'sfl.language',
    place: 'localStorage',
    kind: 'preference',
    who: 'everyone',
    what: 'The language you chose for the site.',
    until:
      'until you choose the language of the browser or clear the data of the site',
  },
  {
    key: 'sfl.ratingSystem',
    place: 'localStorage',
    kind: 'preference',
    who: 'everyone',
    what: 'The scoring system you chose for the tables.',
    until: CLEARED,
  },
  {
    key: 'sfl.beta-welcome.seen',
    place: 'localStorage',
    kind: 'preference',
    who: 'everyone',
    what: 'That you closed the welcome window, so it does not open again.',
    until: CLEARED,
  },
  {
    key: 'sfl.releases.seen',
    place: 'localStorage',
    kind: 'preference',
    who: 'everyone',
    what: 'The last version whose news you opened, so the “new” dot goes away.',
    until: CLEARED,
  },
  {
    key: 'sfl.workingSeason',
    place: 'localStorage',
    kind: 'preference',
    who: 'staff',
    what: 'The season chosen in the admin panel.',
    until: 'until a new season starts',
  },
  {
    key: 'sfl.adminSidebar',
    place: 'localStorage',
    kind: 'preference',
    who: 'staff',
    what: 'That the menu of the admin panel is narrow.',
    until: 'until the menu is made wide again',
  },
  {
    key: 'sfl.gameNote',
    place: 'sessionStorage',
    kind: 'necessary',
    who: 'staff',
    what: 'The note of the old game that is being entered.',
    until: 'until the work on the game ends or the tab is closed',
  },
];

/** Written by an old version of the site; now only erased. */
export const ERASED_KEYS: readonly string[] = ['accessToken'];
