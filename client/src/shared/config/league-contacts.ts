import { InjectionToken } from '@angular/core';

/** A line of the contacts; `href` makes it a link (`mailto:`, `tel:`, a map). */
export interface ContactLine {
  readonly text: string;
  readonly href?: string;
}

export interface SocialLink {
  readonly name: string;
  readonly href: string;
}

export interface LeagueContacts {
  readonly lines: readonly ContactLine[];
  readonly socials: readonly SocialLink[];
}

/**
 * The public contacts of the league, only what the owner gave for the site.
 * An empty list hides its column of the footer (S10.174).
 */
const CONTACTS: LeagueContacts = {
  lines: [],
  socials: [{ name: 'Telegram group', href: 'https://t.me/+gnGMRe26INQ1NWI8' }],
};

export const LEAGUE_CONTACTS = new InjectionToken<LeagueContacts>(
  'LEAGUE_CONTACTS',
  { providedIn: 'root', factory: () => CONTACTS },
);
