import { inject, Service, signal } from '@angular/core';
import { SeasonStore } from '@entities/game';
import type { SeasonCloseTaskKey, SeasonClosing } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { type Observable, Subject, switchMap } from 'rxjs';
import { SeasonClosingService } from '../api/season-closing.service';

/**
 * The closing of a season (S10.140), shared by the menu, the call to close in Games and in the
 * wizard, and the page: a season closed on the page takes the call away everywhere.
 */
@Service()
export class SeasonClosingState {
  private readonly api = inject(SeasonClosingService);
  private readonly seasons = inject(SeasonStore);
  private readonly notify = injectNotifier();

  /** The season that is over and not closed; `null`: nothing waits, `undefined`: not known yet. */
  readonly pending = signal<number | null | undefined>(undefined);
  readonly closing = signal<SeasonClosing | null>(null);
  readonly loading = signal(false);
  /** The task or the action on the way: its button waits. */
  readonly busy = signal<SeasonCloseTaskKey | 'close' | null>(null);

  private asked = false;
  private readonly wanted = new Subject<number>();

  constructor() {
    // The answer of the season asked last wins
    this.wanted
      .pipe(switchMap(season => this.api.get(season).pipe(toResult())))
      .subscribe(result => {
        this.loading.set(false);
        result.match({
          ok: closing => this.closing.set(closing),
          err: error => this.notify.error(error),
        });
      });
  }

  /** Asks once for the whole visit. */
  ensure() {
    if (!this.asked) this.refresh();
  }

  /** What waits to be closed and the season to work in. A failure leaves both as they are. */
  refresh() {
    this.asked = true;
    this.api
      .overview()
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) {
          this.pending.update(known => known ?? null);
          return;
        }
        this.pending.set(result.value.pending);
        this.seasons.start(result.value.working);
      });
  }

  open(season: number) {
    this.closing.set(null);
    this.loading.set(true);
    this.wanted.next(season);
  }

  run(season: number, key: SeasonCloseTaskKey) {
    this.change(key, this.api.run(season, key));
  }
  skip(season: number, key: SeasonCloseTaskKey, reason: string) {
    this.change(key, this.api.skip(season, key, reason));
  }
  unskip(season: number, key: SeasonCloseTaskKey) {
    this.change(key, this.api.unskip(season, key));
  }
  close(season: number) {
    this.change('close', this.api.close(season));
  }
  reopen(season: number, reason: string) {
    this.change('close', this.api.reopen(season, reason));
  }

  private change(
    what: SeasonCloseTaskKey | 'close',
    request: Observable<SeasonClosing>,
  ) {
    this.busy.set(what);
    request.pipe(toResult()).subscribe(result => {
      this.busy.set(null);
      result.match({
        ok: closing => {
          // The person may have turned to another season meanwhile
          if (this.closing()?.season === closing.season)
            this.closing.set(closing);
          if (what === 'close' || what === 'next-season') this.refresh();
        },
        err: error => this.notify.error(error),
      });
    });
  }
}
