import { InjectionToken } from '@angular/core';

/** A line of the contacts; `href` makes it a link (`mailto:`, `tel:`, a map), without it a text. */
export interface ContactLine {
  readonly text: string;
  readonly href?: string;
}

export interface SocialLink {
  readonly name: string;
  /** None: a stub, the name stays a text. */
  readonly href?: string;
}

export interface LeagueContacts {
  /** The footer and the page Privacy */
  readonly email?: ContactLine;
  readonly lines: readonly ContactLine[];
  readonly socials: readonly SocialLink[];
}

/**
 * The public contacts of the league, only what the owner gave for the site.
 * An empty list hides its column of the footer (S10.174). The stubs `dummy …` are the wish of
 * the owner until the real contacts come: put the text and `href` here, nowhere else (S10.188).
 */
const CONTACTS: LeagueContacts = {
  email: { text: 'dummy email' },
  lines: [],
  socials: [
    { name: 'Telegram group', href: 'https://t.me/+gnGMRe26INQ1NWI8' },
    { name: 'dummy social' },
  ],
};

export const LEAGUE_CONTACTS = new InjectionToken<LeagueContacts>(
  'LEAGUE_CONTACTS',
  { providedIn: 'root', factory: () => CONTACTS },
);
