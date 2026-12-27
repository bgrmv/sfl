import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import {
  seasonLabel,
  seasonSchedule,
  type ScheduleState,
  type ScheduleWeek,
} from '@sfl/domain';
import { SKIP_REASON_MAX, type ApiError } from '@sfl/schemas';
import {
  EnumGameStatus,
  GamesStore,
  scoreLine,
  SeasonStore,
} from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { dayText } from '@shared/lib/dates';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT, steadyLoading } from '@shared/ui/kit';
import { filter, type Observable } from 'rxjs';
import { ProcessNotes, WeekTakenError } from '../model/process-notes';

const SHOWS = [
  { key: 'ahead', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'skipped', label: 'Skipped' },
] as const;
type Show = (typeof SHOWS)[number]['key'];

const shows = (week: ScheduleWeek, show: Show) =>
  show === 'skipped'
    ? week.state === 'skipped'
    : week.ahead === (show === 'ahead');

const BADGES: Record<
  ScheduleState,
  { text: string; tone: 'accent' | 'outline' | 'muted' | 'neg' }
> = {
  planned: { text: 'Planned', tone: 'outline' },
  waiting: { text: 'No record', tone: 'outline' },
  draft: { text: 'Draft', tone: 'muted' },
  review: { text: 'On review', tone: 'muted' },
  published: { text: 'Published', tone: 'accent' },
  skipped: { text: 'Skipped', tone: 'neg' },
};

/**
 * Schedule (S10.32): every Saturday of the working season with its state; a week without a game is
 * marked as skipped with a public reason, or brought back. LIVE (FF_ADMIN_PAGE_SCHEDULE).
 */
@Component({
  selector: 'sfl-admin-schedule-page',
  imports: [RouterLink, ...KIT],
  providers: [ProcessNotes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .weeks {
      margin: 0;
      padding: 0;
      list-style: none;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .weeks li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      padding: 12px 16px;
    }
    .weeks li + li {
      border-top: 1px solid var(--sfl-border);
    }
    .weeks li.next {
      box-shadow: inset 3px 0 0 var(--sfl-accent);
    }
    .when {
      flex: 0 0 170px;
    }
    .when b,
    .when span {
      display: block;
    }
    .about {
      flex: 1 1 200px;
      min-width: 0;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_SCHEDULE'"
    >
      <sfl-page-head
        title="Schedule"
        [lead]="
          'Every Saturday of ' +
          seasonName() +
          '. The league plays in any weather; a week without a game is marked as skipped.'
        "
      />

      @if (loading()) {
        <sfl-state
          kind="loading"
          [rows]="6"
        />
      } @else if (games.error()) {
        <sfl-state
          kind="error"
          title="The schedule was not loaded"
        >
          <button
            sflBtn
            type="button"
            (click)="reload()"
          >
            Try again
          </button>
        </sfl-state>
      } @else {
        <sfl-segmented
          label="Show"
          [options]="showLabels()"
          [value]="showLabel()"
          (changed)="pickShow($event)"
        />
        @if (rows().length) {
          <ul
            class="weeks"
            aria-label="Saturdays"
          >
            @for (w of rows(); track w.number) {
              <li
                [class.next]="w.next"
                [attr.data-week]="w.number"
              >
                <div class="when">
                  <b>{{ w.date }}</b>
                  <span class="k-small k-muted">Game {{ w.number }}</span>
                </div>
                <span class="about">{{ w.about }}</span>
                <sfl-badge [tone]="w.badge.tone">{{ w.badge.text }}</sfl-badge>
                @if (canEdit()) {
                  @if (w.canSkip) {
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [disabled]="busy()"
                      [attr.aria-label]="'Mark skipped: ' + w.date"
                      (click)="skip(w)"
                    >
                      Mark skipped
                    </button>
                  }
                  @if (w.canRestore) {
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [disabled]="busy()"
                      [attr.aria-label]="'Undo the skip: ' + w.date"
                      (click)="restore(w)"
                    >
                      Undo
                    </button>
                  } @else {
                    <a
                      sflBtn
                      size="sm"
                      variant="secondary"
                      [routerLink]="w.link | sflPage"
                      [queryParams]="w.query"
                      [attr.aria-label]="w.action + ': ' + w.date"
                    >
                      {{ w.action }}
                    </a>
                  }
                }
              </li>
            }
          </ul>
        } @else {
          <sfl-state
            icon="calendar"
            [title]="
              current() === 'skipped' ? 'No skipped weeks' : 'No Saturdays here'
            "
            text="The other tabs show the rest of the season."
          />
        }
      }
    </div>
  `,
})
export class AdminSchedulePageComponent {
  protected readonly games = inject(GamesStore);
  private readonly season = inject(SeasonStore).season;
  private readonly notes = inject(ProcessNotes);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();

  /** `?show=` of the address. */
  readonly show = input<string | undefined>();

  protected readonly seasonName = computed(() => seasonLabel(this.season()));
  protected readonly canEdit = computed(() => this.auth.can('games.edit'));
  protected readonly busy = signal(false);

  /** The store keeps the old season until the new one comes: that is loading, not data. */
  protected readonly loading = steadyLoading(
    computed(
      () =>
        this.games.loading() &&
        (!this.games.gamesEntities().length ||
          this.games.gamesEntities().some(g => g.season !== this.season())),
    ),
  );

  private readonly saved = computed(
    () =>
      new Map(
        this.games
          .gamesEntities()
          .filter(
            g =>
              g.season === this.season() && g.status !== EnumGameStatus.Furture,
          )
          .map(g => [g.number, g]),
      ),
  );
  private readonly weeks = computed(() =>
    seasonSchedule(
      this.season(),
      [...this.saved().values()].map(g => ({
        number: g.number,
        status: g.status,
        statistics: g.statistics.length,
      })),
      new Date(),
    ),
  );

  /** A season that is over opens on its past. */
  protected readonly current = computed<Show>(
    () =>
      SHOWS.find(s => s.key === this.show())?.key ??
      (this.weeks().some(w => w.ahead) ? 'ahead' : 'past'),
  );
  private readonly options = computed(() =>
    SHOWS.map(s => ({
      key: s.key,
      text: `${s.label} ${this.weeks().filter(w => shows(w, s.key)).length}`,
    })),
  );
  protected readonly showLabels = computed(() =>
    this.options().map(o => o.text),
  );
  protected readonly showLabel = computed(
    () => this.options().find(o => o.key === this.current())!.text,
  );
  protected pickShow(text: string) {
    void this.router.navigate([], {
      queryParams: { show: this.options().find(o => o.text === text)?.key },
      queryParamsHandling: 'merge',
    });
  }

  protected readonly rows = computed(() => {
    const show = this.current();
    const list = this.weeks()
      .filter(w => shows(w, show))
      .map(w => {
        const game = this.saved().get(w.number);
        return {
          ...w,
          date: dayText(w.day),
          badge: BADGES[w.state],
          about: this.about(w),
          action: this.actionOf(w.state),
          // A week without a record opens a new game on its Saturday
          link: game
            ? ['/admin/wizard', this.season(), w.number]
            : ['/admin/wizard'],
          query: game ? null : { date: w.day },
        };
      });
    // What is ahead starts with the nearest, the rest with the newest
    return show === 'ahead' ? list : list.reverse();
  });

  private about(week: ScheduleWeek): string {
    const game = this.saved().get(week.number);
    if (week.state === 'skipped') return game?.skipReason || 'No reason given';
    if (week.state === 'published' && game)
      return scoreLine(game, () => undefined);
    return week.next ? 'Next game' : '';
  }

  private actionOf(state: ScheduleState): string {
    if (state === 'published') return 'View';
    return state === 'planned' || state === 'waiting'
      ? 'Create game'
      : 'Continue';
  }

  protected skip(week: { number: number; date: string }) {
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, string | false>(
        ConfirmDialogComponent,
        {
          data: {
            title: `No game on ${week.date}?`,
            text: 'The week keeps its number: no squads, no statistics, no effect on any rating. You can undo it here.',
            confirmLabel: 'Mark skipped',
            reason: {
              label: 'Reason, everyone will see it (optional)',
              optional: true,
              max: SKIP_REASON_MAX,
            },
          },
        },
      )
      .afterClosed()
      // An empty reason is an answer too; `false` and `undefined` are a cancel
      .pipe(filter(reason => typeof reason === 'string'))
      .subscribe(reason =>
        this.run(
          this.notes.skip(this.weekOf(week), reason),
          `${week.date}: skipped`,
        ),
      );
  }

  protected restore(week: { number: number; date: string }) {
    this.run(
      this.notes.restore(this.weekOf(week)),
      `${week.date}: back in the schedule`,
    );
  }

  private weekOf({ number }: { number: number }) {
    return { season: this.season(), number };
  }

  private run(request: Observable<unknown>, done: string) {
    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.notify.success(done);
        this.reload();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        if (e instanceof WeekTakenError) this.notify.fail(e.message);
        else this.notify.error(e as ApiError);
        // The week may have changed since the list was read
        this.reload();
      },
    });
  }

  protected reload() {
    this.games.initGamesStore({ season: this.season() });
  }
}
