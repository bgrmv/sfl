import { computed, effect, inject, Service, signal } from '@angular/core';
import { AuthService } from '@shared/auth/auth.service';
// Straight from the file, not the index of the kit: the store is in the first bundle (S12.3)
import { FeatureService } from '@shared/ui/kit/feature';

/** Kept for the tab only: the note is private. */
export const NOTE_KEY = 'sfl.gameNote';

/** The game being processed, with its texts as they are. */
export interface ProcessedGame {
  season: number;
  number: number;
  /** The Saturday, `2015-11-14`. */
  day: string;
  /** The private note of the staff. */
  note: string;
  /** The pasted round review, empty without one. */
  review: string;
}

/** Where the window stands: its own place on the right, or where the person dragged it. */
export interface NotePlace {
  x: number;
  y: number;
}

interface Kept {
  /** The account that processes the game: the note is not shown to the next one. */
  owner: string;
  game: ProcessedGame;
  open: boolean;
  minimised: boolean;
  place: NotePlace | null;
}

/** "14 Nov 2015": the day of the league is a UTC day. */
export const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

function read(): Kept | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(NOTE_KEY) ?? 'null');
    return kept?.owner && kept.game?.day ? (kept as Kept) : null;
  } catch {
    return null;
  }
}

/**
 * The old game that is being processed and its floating note (S10.40): one for the whole site,
 * so the note stays while the person walks through the steps and the pages, and after a reload.
 */
@Service()
export class GameNoteStore {
  private readonly auth = inject(AuthService);
  private readonly features = inject(FeatureService);
  /** The flag may open with the sign-in of the person (S8.29). */
  private readonly on = computed(() => this.features.isOn('FF_ADMIN_PROCESS'));
  private readonly kept = signal<Kept | null>(read());

  private readonly mine = computed(() => {
    const kept = this.kept();
    return this.on() &&
      kept &&
      kept.owner === this.auth.user()?.id &&
      this.auth.can('games.edit')
      ? kept
      : null;
  });
  readonly game = computed(() => this.mine()?.game ?? null);
  readonly open = computed(() => this.mine()?.open ?? false);
  readonly minimised = computed(() => this.mine()?.minimised ?? false);
  readonly place = computed(() => this.mine()?.place ?? null);

  constructor() {
    // Signed out, or another person: the text does not stay in the browser. At the start of the
    // page nobody is signed in yet: that is not a sign-out
    let last: string | undefined;
    effect(() => {
      const id = this.auth.user()?.id;
      const owner = this.kept()?.owner;
      if (owner && ((last && !id) || (id && id !== owner))) this.stop();
      last = id;
    });
  }

  start(game: ProcessedGame) {
    const owner = this.auth.user()?.id;
    if (!this.on() || !owner) return;
    this.write({
      owner,
      game,
      open: true,
      minimised: false,
      place: this.place(),
    });
  }

  /** The text of the same game was changed in the wizard. */
  refresh(game: ProcessedGame) {
    const now = this.game();
    if (!now || now.season !== game.season || now.number !== game.number)
      return;
    if (now.note === game.note && now.review === game.review) return;
    this.patch({ game });
  }

  /** The processing ends: the note is on the server, here it is forgotten. */
  stop() {
    this.write(null);
  }

  show() {
    this.patch({ open: true, minimised: false });
  }
  close() {
    this.patch({ open: false });
  }
  minimise() {
    this.patch({ minimised: true });
  }
  /** `null`: back to its own place on the right. */
  moveTo(place: NotePlace | null) {
    this.patch({ place });
  }

  private patch(part: Partial<Kept>) {
    const kept = this.kept();
    if (kept) this.write({ ...kept, ...part });
  }

  private write(kept: Kept | null) {
    this.kept.set(kept);
    try {
      if (kept) sessionStorage.setItem(NOTE_KEY, JSON.stringify(kept));
      else sessionStorage.removeItem(NOTE_KEY);
    } catch {
      // a blocked storage only forgets the note on a reload
    }
  }
}
