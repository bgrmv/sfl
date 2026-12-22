import { computed, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';

/**
 * The public list of a season in portions, newest first (S10.102): the first portion comes
 * with the season, the next one when the reader scrolls to the end. A portion shorter than
 * `size` ends the list. A new season drops what was loaded, an answer of the old one is
 * ignored.
 */
export class GamesFeed<T> {
  private readonly loaded = signal<T[]>([]);
  private readonly busy = signal(false);
  private readonly ended = signal(false);
  private readonly failed = signal(false);
  private season: number | null = null;
  private kind = '';
  private pending?: Subscription;

  readonly items = this.loaded.asReadonly();
  readonly loading = this.busy.asReadonly();
  readonly done = this.ended.asReadonly();
  readonly error = this.failed.asReadonly();
  /** Nothing yet, and the first portion is on its way. */
  readonly first = computed(() => this.busy() && !this.loaded().length);

  constructor(
    private readonly fetch: (season: number, offset: number) => Observable<T[]>,
    readonly size: number,
  ) {}

  /**
   * Opens a season: the list starts over with its newest portion. Another `kind` of the
   * same season (the drafts of the staff too) starts over as well.
   */
  open(season: number, kind = '') {
    if (season === this.season && kind === this.kind) return;
    this.season = season;
    this.kind = kind;
    this.pending?.unsubscribe();
    this.loaded.set([]);
    this.ended.set(false);
    this.failed.set(false);
    this.busy.set(false);
    this.more();
  }

  /** Asks the next portion; nothing while one is on its way or the list has ended. */
  more() {
    if (this.season === null || this.busy() || this.ended()) return;
    const season = this.season;
    this.busy.set(true);
    this.failed.set(false);
    this.pending = this.fetch(season, this.loaded().length).subscribe({
      next: portion => {
        if (season !== this.season) return;
        this.loaded.update(list => [...list, ...portion]);
        this.ended.set(portion.length < this.size);
        this.busy.set(false);
      },
      error: () => {
        if (season !== this.season) return;
        this.failed.set(true);
        this.busy.set(false);
      },
    });
  }
}
