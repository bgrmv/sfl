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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { catchError, filter, map, of, Subject, switchMap } from 'rxjs';
import {
  FIRST_ARCHIVE_SEASON,
  FIRST_SEASON,
  seasonLabel,
  weeksInSeason,
} from '@sfl/domain';
import type { ApiError, QueueWeeks } from '@sfl/schemas';
import {
  GameService,
  GamesStore,
  ProcessQueueStore,
  SeasonStore,
} from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';
import {
  ProcessNotes,
  saturdayOf,
  WeekTakenError,
} from '../model/process-notes';
import { dayText } from '@shared/lib/dates';

const PORTION = 20;

const SHOWS = [
  { key: 'waiting', label: 'Waiting' },
  { key: 'note', label: 'With a note' },
  { key: 'no-note', label: 'No note' },
  { key: 'started', label: 'In work' },
  { key: 'processed', label: 'Processed' },
  { key: 'archive', label: 'Archive 1980–2010' },
] as const;
type Show = (typeof SHOWS)[number]['key'];
type Week = QueueWeeks['weeks'][number];

/**
 * Process games (S10.40): the past Saturdays since 2011 on the way to the statistics. LIVE
 * (FF_ADMIN_PAGE_PROCESS). The seasons before are an archive: they are counted, nothing waits in them.
 */
@Component({
  selector: 'sfl-admin-process-page',
  imports: [RouterLink, ...KIT],
  providers: [ProcessNotes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .legend i {
      width: 12px;
      height: 12px;
      border-radius: 2px;
    }
    .chart {
      display: flex;
      align-items: flex-end;
      gap: 3px;
      height: 110px;
    }
    .chart > span {
      flex: 1 1 0;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      min-width: 0;
      height: 100%;
      border-radius: 2px;
      overflow: hidden;
    }
    .chart > .archive,
    .legend .archive {
      border: 1px dashed var(--sfl-muted);
    }
    .chart > .archive {
      opacity: 0.5;
    }
    .waiting {
      background: var(--sfl-chip);
    }
    .started {
      background: var(--sfl-note);
    }
    .done {
      background: var(--sfl-accent);
    }
    .axis {
      display: flex;
      justify-content: space-between;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    .tools {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .queue {
      margin: 0;
      padding: 0;
      list-style: none;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .queue li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
      padding: 12px 16px;
    }
    .queue li + li {
      border-top: 1px solid var(--sfl-border);
    }
    .when {
      flex: 0 0 170px;
    }
    .when b,
    .when span {
      display: block;
    }
    .start {
      flex: 1 1 260px;
      min-width: 0;
      overflow: hidden;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_PROCESS'"
    >
      <sfl-page-head
        title="Process games"
        lead="Turn the notes of old games into filled games. Statistics have been kept since 2011."
      >
        @if (canEdit() && store.summary()?.next; as next) {
          <a
            *sflPage="['/admin/process', next.season, next.number]"
            sflBtn
            [routerLink]="['/admin/process', next.season, next.number]"
          >
            Process the next one
          </a>
        }
      </sfl-page-head>

      @if (store.summary(); as s) {
        <div class="k-grid-kpi">
          <sfl-stat
            label="Waiting since 2011"
            [value]="s.waiting"
            [sub]="'of ' + s.total + ' Saturdays'"
          />
          <sfl-stat
            label="With a note"
            [value]="s.withNote"
            [sub]="s.waiting - s.withNote + ' without a note'"
          />
          <sfl-stat
            label="In work"
            [value]="s.started"
            sub="drafts and games on review"
          />
          <sfl-stat
            label="Processed"
            [value]="s.published + s.skipped"
            [sub]="s.published + ' published, ' + s.skipped + ' skipped'"
          />
        </div>
        <sfl-card title="Saturdays by season">
          <div class="legend">
            <span>
              <i class="done"></i>
              Processed
            </span>
            <span>
              <i class="started"></i>
              In work
            </span>
            <span>
              <i class="waiting"></i>
              Waiting
            </span>
            <span>
              <i class="archive"></i>
              Archive 1980–2010: {{ s.archive }} Saturdays, no statistics kept
            </span>
          </div>
          <div
            class="chart"
            role="img"
            [attr.aria-label]="chartLabel()"
          >
            @for (b of bars(); track b.season) {
              @if (b.archive) {
                <span
                  class="archive"
                  [title]="b.title"
                ></span>
              } @else {
                <span [title]="b.title">
                  <span
                    class="waiting"
                    [style.flex-grow]="b.waiting"
                  ></span>
                  <span
                    class="started"
                    [style.flex-grow]="b.started"
                  ></span>
                  <span
                    class="done"
                    [style.flex-grow]="b.done"
                  ></span>
                </span>
              }
            }
          </div>
          <div
            class="axis"
            aria-hidden="true"
          >
            <span>{{ seasonName(firstArchive) }}</span>
            <span>{{ seasonName(bars().at(-1)!.season) }}</span>
          </div>
        </sfl-card>
      } @else if (store.failed()) {
        <sfl-state
          kind="error"
          title="The queue was not loaded"
        >
          <button
            sflBtn
            type="button"
            (click)="store.load(); reload()"
          >
            Try again
          </button>
        </sfl-state>
      } @else {
        <sfl-state
          kind="loading"
          layout="grid"
          [rows]="1"
        />
      }

      <div class="tools">
        <sfl-segmented
          label="Show"
          [options]="showLabels"
          [value]="showLabel()"
          (changed)="pickShow($event)"
        />
        @if (current() !== 'archive') {
          <div class="k-field">
            <label for="process-season">Season</label>
            <select
              id="process-season"
              class="k-select"
              (change)="pickSeason($any($event.target).value)"
            >
              <option
                value=""
                [selected]="!picked()"
              >
                All since 2011
              </option>
              @for (y of seasons(); track y) {
                <option
                  [value]="y"
                  [selected]="y === picked()"
                >
                  {{ seasonName(y) }}
                </option>
              }
            </select>
          </div>
        }
      </div>

      @if (current() === 'archive') {
        <p class="k-callout">
          The league has played since 1980, the statistics start in 2011. These
          games are counted, but nothing waits for you here.
        </p>
        <ul
          class="queue"
          aria-label="Seasons of the archive"
        >
          @for (a of archive; track a.season) {
            <li>
              <b class="when">{{ seasonName(a.season) }}</b>
              <span class="start">{{ a.weeks }} Saturdays</span>
              <sfl-badge tone="outline">Archive</sfl-badge>
            </li>
          }
        </ul>
      } @else if (weeks(); as list) {
        <p
          class="k-hint"
          role="status"
        >
          {{ list.length }} of {{ total() }}
        </p>
        @if (list.length) {
          <ul
            class="queue"
            aria-label="Saturdays"
          >
            @for (w of rows(); track w.key) {
              <li [attr.data-week]="w.key">
                <div class="when">
                  <b>{{ w.day }}</b>
                  <span class="k-small k-muted">
                    Game {{ w.number }} · {{ seasonName(w.season) }}
                  </span>
                </div>
                <span class="start">{{ w.note || 'No note' }}</span>
                <sfl-badge [tone]="w.badge.tone">{{ w.badge.text }}</sfl-badge>
                @if (w.state === 'waiting') {
                  @if (canEdit()) {
                    @if (!w.note) {
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [disabled]="busy()"
                        [attr.aria-label]="'Mark skipped: ' + w.day"
                        (click)="skip(w)"
                      >
                        Mark skipped
                      </button>
                    }
                    <a
                      *sflPage="['/admin/process', w.season, w.number]"
                      sflBtn
                      size="sm"
                      [variant]="w.note ? 'primary' : 'secondary'"
                      [routerLink]="['/admin/process', w.season, w.number]"
                      [attr.aria-label]="'Process the game of ' + w.day"
                    >
                      Process
                    </a>
                  }
                } @else {
                  <a
                    *sflPage="['/admin/wizard', w.season, w.number]"
                    sflBtn
                    size="sm"
                    variant="ghost"
                    [routerLink]="['/admin/wizard', w.season, w.number]"
                    [attr.aria-label]="
                      (w.state === 'started' ? 'Continue' : 'Open') +
                      ' the game of ' +
                      w.day
                    "
                  >
                    {{ w.state === 'started' ? 'Continue' : 'Open' }}
                  </a>
                }
              </li>
            }
          </ul>
        } @else {
          <sfl-state
            icon="check-circle"
            title="Nothing here"
            text="Another filter or season shows the rest."
          />
        }
        @if (list.length < total()) {
          <button
            sflBtn
            variant="secondary"
            type="button"
            [disabled]="loading()"
            (click)="more()"
          >
            Show more
          </button>
        }
      } @else if (!failed()) {
        <sfl-state
          kind="loading"
          [rows]="6"
        />
      } @else {
        <sfl-state
          kind="error"
          title="The list was not loaded"
        >
          <button
            sflBtn
            type="button"
            (click)="reload()"
          >
            Try again
          </button>
        </sfl-state>
      }
    </div>
  `,
})
export class AdminProcessPageComponent {
  protected readonly store = inject(ProcessQueueStore);
  private readonly api = inject(GameService);
  private readonly notes = inject(ProcessNotes);
  private readonly games = inject(GamesStore);
  private readonly working = inject(SeasonStore);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();

  /** `?show=` and `?season=` of the address. */
  readonly show = input<string | undefined>();
  readonly season = input<string | undefined>();
  protected readonly current = computed<Show>(
    () => SHOWS.find(s => s.key === this.show())?.key ?? 'waiting',
  );
  protected readonly picked = computed(() => {
    const season = Number(this.season());
    return Number.isInteger(season) && season >= FIRST_SEASON ? season : null;
  });

  protected readonly canEdit = computed(() => this.auth.can('games.edit'));
  protected readonly seasonName = seasonLabel;
  protected readonly firstArchive = FIRST_ARCHIVE_SEASON;
  protected readonly archive = Array.from(
    { length: FIRST_SEASON - FIRST_ARCHIVE_SEASON },
    (_, i) => FIRST_SEASON - 1 - i,
  ).map(season => ({ season, weeks: weeksInSeason(season) }));

  protected readonly bars = computed(() => [
    ...[...this.archive].reverse().map(a => ({
      season: a.season,
      archive: true,
      waiting: 0,
      started: 0,
      done: 0,
      title: `${seasonLabel(a.season)}: archive`,
    })),
    ...(this.store.summary()?.seasons ?? []).map(s => ({
      season: s.season,
      archive: false,
      waiting: s.waiting,
      started: s.started,
      done: s.published + s.skipped,
      title: `${seasonLabel(s.season)}: ${s.waiting} waiting, ${s.started} in work, ${s.published + s.skipped} processed`,
    })),
  ]);
  protected readonly chartLabel = computed(
    () =>
      `1980–2010: archive without statistics. ${this.bars()
        .filter(b => !b.archive)
        .map(b => b.title)
        .join('. ')}`,
  );
  protected readonly seasons = computed(() =>
    (this.store.summary()?.seasons ?? []).map(s => s.season).reverse(),
  );

  protected readonly showLabels = SHOWS.map(s => s.label);
  protected readonly showLabel = computed(
    () => SHOWS.find(s => s.key === this.current())!.label,
  );
  protected pickShow(label: string) {
    const key = SHOWS.find(s => s.label === label)?.key;
    this.navigate({ show: key === 'waiting' ? null : key });
  }
  protected pickSeason(season: string) {
    this.navigate({ season: season || null });
  }
  private navigate(queryParams: Record<string, string | null | undefined>) {
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  // ---- the list, in portions
  protected readonly weeks = signal<Week[] | null>(null);
  protected readonly total = signal(0);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  private readonly ask = new Subject<{ offset: number; limit: number }>();

  protected readonly rows = computed(() =>
    (this.weeks() ?? []).map(w => ({
      ...w,
      key: `${w.season}/${w.number}`,
      day: dayText(saturdayOf(w)!),
      badge:
        w.state === 'waiting'
          ? w.note
            ? { text: 'Has a note', tone: 'accent' as const }
            : { text: 'No note', tone: 'outline' as const }
          : {
              text: {
                started: 'In work',
                published: 'Published',
                skipped: 'Skipped',
              }[w.state],
              tone: 'outline' as const,
            },
    })),
  );

  constructor() {
    this.ask
      .pipe(
        switchMap(({ offset, limit }) => {
          this.loading.set(true);
          this.failed.set(false);
          return this.api
            .queueWeeks({
              show: this.current(),
              ...(this.picked() ? { season: this.picked()! } : {}),
              offset,
              limit,
            })
            .pipe(
              map(answer => ({ offset, answer })),
              catchError(() => of({ offset, answer: null })),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ offset, answer }) => {
        this.loading.set(false);
        if (!answer) {
          this.failed.set(true);
          return;
        }
        this.total.set(answer.total);
        this.weeks.update(now => [
          ...(offset ? (now ?? []) : []),
          ...answer.weeks,
        ]);
      });
    effect(() => {
      const list = this.current() !== 'archive';
      this.picked();
      untracked(() => {
        this.weeks.set(null);
        if (list) this.ask.next({ offset: 0, limit: PORTION });
      });
    });
  }

  protected more() {
    this.ask.next({ offset: this.weeks()?.length ?? 0, limit: PORTION });
  }
  /** The same rows again, as many as are open. */
  protected reload() {
    this.ask.next({
      offset: 0,
      limit: Math.max(PORTION, this.weeks()?.length ?? 0),
    });
  }

  protected skip(week: { season: number; number: number; day: string }) {
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
        ConfirmDialogComponent,
        {
          data: {
            title: 'No game that week?',
            text: `The Saturday ${week.day} is marked as skipped: no squads, outside every rating. The wizard can undo it.`,
            confirmLabel: 'Mark skipped',
          },
        },
      )
      .afterClosed()
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.busy.set(true);
          return this.notes.skip(week);
        }),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notify.success(`${week.day}: skipped`);
          this.refresh();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          if (e instanceof WeekTakenError) this.notify.fail(e.message);
          else this.notify.error(e as ApiError);
          this.refresh();
        },
      });
  }
  /** The menu counts again too: it follows the games of the working season. */
  private refresh() {
    this.games.initGamesStore({ season: this.working.season() });
    this.reload();
  }
}
