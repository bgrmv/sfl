import { Injectable, InjectionToken, signal } from '@angular/core';
import type { NameView } from '@sfl/domain';

export interface KnownPerson {
  name?: string;
  nickname?: string;
  /** Only when the server sent it: a hidden one goes to the staff alone (S10.168). */
  surname?: string;
  surnameHidden?: boolean;
  /** The same for the nickname (S10.218). */
  nicknameHidden?: boolean;
  surnameLetter?: string;
}

interface PersonSource {
  id: string;
  user?: unknown;
}

interface SentUser {
  id?: string;
  name?: string;
  nickname?: string;
  surname?: string;
  surnameHidden?: boolean;
  nicknameHidden?: boolean;
  initials?: string;
}

/**
 * The people of the players the pages have loaded, by the id of the player: `sfl-person-name [of]`
 * takes the hint from here, so a page passes an id and no parts of a name (S10.95).
 */
@Injectable({ providedIn: 'root' })
export class PersonDirectory {
  private readonly people = signal<ReadonlyMap<string, KnownPerson>>(new Map());

  learn(players: readonly PersonSource[]) {
    const known = new Map(this.people());
    for (const { id, user } of players) {
      if (!user || typeof user !== 'object') continue;
      const sent = user as SentUser;
      const { name, nickname, surname, initials } = sent;
      const person = {
        name,
        nickname,
        surname,
        surnameHidden: sent.surnameHidden,
        nicknameHidden: sent.nicknameHidden,
        surnameLetter: initials && [...initials][1],
      };
      known.set(id, person);
      // The staff also gets the id of the account: a comment or a question names it
      if (sent.id) known.set(sent.id, person);
    }
    this.people.set(known);
  }

  find(id: string | null | undefined): KnownPerson | null {
    return (id && this.people().get(id)) || null;
  }
}

/** What a hint says of a hidden surname: whole in the admin area only (`ADMIN_NAMES`). */
export const NAME_VIEW = new InjectionToken<NameView>('NAME_VIEW', {
  providedIn: 'root',
  factory: () => 'site',
});

/** For the layout of the admin area and its dialogs: those are made outside of the layout. */
export const ADMIN_NAMES = {
  provide: NAME_VIEW,
  useValue: 'staff' satisfies NameView,
};
