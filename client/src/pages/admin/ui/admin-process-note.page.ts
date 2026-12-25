import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of, type Observable, type Subscription } from 'rxjs';
import {
  FIRST_SEASON,
  gameWeek,
  isGameDay,
  noteHints,
  seasonLabel,
  seasonOf,
} from '@sfl/domain';
import { STAFF_NOTE_MAX, type ApiError } from '@sfl/schemas';
import { GamesStore, SeasonStore, type IGameDTO } from '@entities/game';
import { PlayersService } from '@entities/player';
import { dayLabel, GameNoteStore } from '@features/game-note';
import type { CanLeave } from '@shared/lib/can-leave';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';
import { noteFound } from '../model/note-found';
import {
  ProcessNotes,
  saturdayOf,
  WeekTakenError,
} from '../model/process-notes';

/**
 * The step Note of an old game (S10.40): the text copied by hand from the old site and what the
 * system reads in it. Suggestions only; the game is filled in the wizard with the note beside it.
 */
@Component({
  selector: 'sfl-admin-process-note-page',
  imports: [RouterLink, ...KIT],
  providers: [ProcessNotes, PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onUnload($event)' },
  styles: `
    .date {
      max-width: 220px;
    }
    .note {
      min-height: 220px;
      line-height: 1.6;
    }
    .found {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .found li {
      padding: 4px 12px;
      border: 1px solid transparent;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-surface-2);
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .found .warn {
      border-color: var(--sfl-neg);
      background: transparent;
      color: var(--sfl-neg);
    }
  `,
  template: `
    <div
      class="k-page k-page--narrow"
      *sflFeature="'FF_ADMIN_PROCESS'"
    >
      <a
        *sflPage="'/admin/process'"
        routerLink="/admin/process"
      >
        Back to the queue
      </a>
      <sfl-page-head
        title="Old game · note"
        [lead]="
          'Game ' +
          number() +
          ' of ' +
          seasonName(week().season) +
          '. Paste the text of the game from the old site as it is. It stays next to you while you fill the game.'
        "
      />
      @if (!day()) {
        <sfl-state
          kind="error"
          title="There is no such Saturday"
          text="Open the queue and choose a game there."
        />
      } @else if (failed()) {
        <sfl-state
          kind="error"
          title="The game was not loaded"
        >
          <button
            sflBtn
            type="button"
            (click)="load()"
          >
            Try again
          </button>
        </sfl-state>
      } @else if (loading()) {
        <sfl-state
          kind="loading"
          [rows]="4"
        />
      } @else if (taken()) {
        <p class="k-callout">
          The game of {{ dayText() }} is already past the note.
          <a [routerLink]="['/admin/wizard', week().season, week().number]">
            Open it in the wizard
          </a>
        </p>
      } @else {
        <div class="k-field date">
          <label for="process-date">Date of the game</label>
          <input
            id="process-date"
            class="k-input"
            type="date"
            step="7"
            min="2010-12-04"
            [max]="today"
            [value]="day()"
            [attr.aria-invalid]="dateProblem() ? 'true' : null"
            aria-describedby="process-date-hint"
            (change)="pickDate($any($event.target).value)"
          />
          <span
            id="process-date-hint"
            class="k-hint"
            [attr.role]="dateProblem() ? 'alert' : null"
          >
            {{ dateProblem() ?? 'A Saturday: the league plays on Saturdays.' }}
          </span>
        </div>
        <div class="k-field">
          <label for="process-note">Note</label>
          <textarea
            id="process-note"
            class="k-textarea note"
            aria-describedby="process-note-hint"
            [attr.maxlength]="max"
            [value]="text()"
            (input)="text.set($any($event.target).value)"
          ></textarea>
          <span
            id="process-note-hint"
            class="k-hint"
          >
            {{ text().length }} / {{ max }}. The note is private: only the staff
            sees it, it is not published.
          </span>
        </div>
        @if (review()) {
          <details>
            <summary>This game has a round review already</summary>
            <p style="white-space: pre-wrap">{{ review() }}</p>
          </details>
        }
        <sfl-card title="What the system found in the text">
          @if (found().length) {
            <ul class="found">
              @for (f of found(); track f.text) {
                <li [class.warn]="f.warn">
                  @if (f.warn) {
                    <span aria-hidden="true">⚠</span>
                    <span class="k-visually-hidden">Check:</span>
                  }
                  {{ f.text }}
                </li>
              }
            </ul>
          } @else {
            <p class="k-muted">Nothing yet.</p>
          }
          <p class="k-hint">
            Suggestions only. You check every name and number in the next steps.
          </p>
        </sfl-card>
        <div class="k-row">
          <button
            sflBtn
            type="button"
            [disabled]="saving()"
            (click)="save(true)"
          >
            Save and continue
          </button>
          <button
            sflBtn
            variant="secondary"
            type="button"
            [disabled]="saving() || !dirty()"
            (click)="save(false)"
          >
            Save for later
          </button>
          @if (!text().trim() && !review()) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="saving()"
              (click)="skip()"
            >
              No game: mark skipped
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class AdminProcessNotePageComponent implements CanLeave {
  private readonly notes = inject(ProcessNotes);
  private readonly games = inject(GamesStore);
  private readonly working = inject(SeasonStore);
  private readonly floating = inject(GameNoteStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();

  /** `/admin/process/:season/:number` */
  readonly season = input.required<string>();
  readonly number = input.required<string>();
  protected readonly week = computed(() => ({
    season: Number(this.season()),
    number: Number(this.number()),
  }));
  protected readonly today = new Date().toISOString().slice(0, 10);
  /** The Saturday; null for an address outside the league or in the future. */
  protected readonly day = computed(() => {
    const { season, number } = this.week();
    if (!Number.isInteger(season) || season < FIRST_SEASON || season > 2100)
      return null;
    const day = saturdayOf({ season, number });
    return day && day <= this.today ? day : null;
  });
  protected readonly dayText = computed(() => dayLabel(this.day()!));
  protected readonly seasonName = seasonLabel;
  protected readonly max = STAFF_NOTE_MAX;

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  private readonly game = signal<IGameDTO | null>(null);
  private readonly saved = computed(() => this.game()?.staffNote ?? '');
  protected readonly review = computed(
    () => this.game()?.kornatovskyNote ?? '',
  );
  protected readonly text = signal('');
  protected readonly dirty = computed(() => this.text() !== this.saved());
  /** Somebody fills the game or the week is closed: it is no longer about the note. */
  protected readonly taken = computed(() => {
    const game = this.game();
    return !!game && (game.status !== 'new' || game.statistics.length > 0);
  });

  private readonly league = signal<string[][]>([]);
  protected readonly found = computed(() =>
    noteFound(
      noteHints(this.text() || this.review(), this.league()),
      this.day()!,
    ),
  );

  private request: Subscription | null = null;
  /** The page itself leads away: nothing is lost. */
  private leaving = false;

  constructor() {
    inject(PlayersService)
      .find()
      .pipe(catchError(() => of([])))
      .subscribe(players =>
        this.league.set(
          players.map(p => [
            p.nickname,
            [p.user?.name, p.user?.surname].filter(Boolean).join(' '),
            p.user?.surname ?? '',
          ]),
        ),
      );
    effect(() => {
      this.week();
      untracked(() => this.load());
    });
  }

  protected load() {
    this.request?.unsubscribe();
    this.leaving = false;
    if (!this.day()) return;
    // Typed before the date was corrected: it goes to the new day
    const typed = this.dirty() ? this.text() : '';
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.notes.find(this.week()).subscribe({
      next: game => {
        this.game.set(game);
        const own = game?.staffNote ?? '';
        if (own && typed)
          this.notify.notice('This Saturday has a note already: both are kept');
        this.text.set([own, typed].filter(Boolean).join('\n\n'));
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected readonly dateProblem = signal<string | null>(null);
  protected pickDate(value: string) {
    const day = new Date(`${value}T00:00:00Z`);
    if (
      Number.isNaN(day.getTime()) ||
      !isGameDay(day) ||
      value > this.today ||
      seasonOf(day) < FIRST_SEASON
    ) {
      this.dateProblem.set('Pick a past Saturday since 4 December 2010.');
      return;
    }
    this.dateProblem.set(null);
    this.leave(['/admin/process', seasonOf(day), gameWeek(day)]);
  }

  protected save(go: boolean) {
    const { season, number } = this.week();
    const next = (game: IGameDTO | null) => {
      if (!go) return this.leave(['/admin/process']);
      this.floating.start({
        season,
        number,
        day: this.day()!,
        note: this.text(),
        review: game?.kornatovskyNote ?? '',
      });
      this.leave(['/admin/wizard', season, number]);
    };
    // Nothing new to write: the wizard opens at once
    if (this.game() && !this.dirty()) return next(this.game());
    this.write(
      this.notes.saveNote(this.week(), this.text(), this.game()?.version),
      go ? null : 'Note saved',
      next,
    );
  }

  protected skip() {
    this.write(this.notes.skip(this.week()), `${this.dayText()}: skipped`, () =>
      this.leave(['/admin/process']),
    );
  }

  private write(
    request: Observable<IGameDTO>,
    done: string | null,
    next: (game: IGameDTO) => void,
  ) {
    this.saving.set(true);
    request.subscribe({
      next: game => {
        this.saving.set(false);
        if (done) this.notify.success(done);
        // The counters of the menu follow the games of the working season
        this.games.initGamesStore({ season: this.working.season() });
        next(game);
      },
      error: (e: unknown) => {
        this.saving.set(false);
        if (e instanceof WeekTakenError) this.notify.fail(e.message);
        else this.notify.error(e as ApiError);
      },
    });
  }

  private leave(to: unknown[]) {
    this.leaving = true;
    void this.router.navigate(to);
  }

  canLeave(): boolean | Observable<boolean> {
    if (this.leaving || this.loading() || !this.dirty()) return true;
    return this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
        ConfirmDialogComponent,
        {
          data: {
            title: 'Leave without saving?',
            text: 'The text of the note is not saved yet.',
            confirmLabel: 'Leave without saving',
            cancelLabel: 'Stay',
          },
        },
      )
      .afterClosed()
      .pipe(map(Boolean));
  }
  protected onUnload(event: BeforeUnloadEvent) {
    if (!this.loading() && this.dirty()) event.preventDefault();
  }
}
