import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { SeasonStore } from '@entities/game';
import { PlayersService, PlayersStore, adminNameOf } from '@entities/player';
import {
  lastEndedSeason,
  lastSaturdayOfSeason,
  saturdaysOfSeason,
  seasonLabel,
} from '@sfl/domain';
import type { SeasonClosing, UnfinishedProblem } from '@sfl/schemas';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';
import { SeasonClosingState } from '../model/season-closing';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

type Task = SeasonClosing['tasks'][number];

const PROBLEMS: Record<UnfinishedProblem, string> = {
  missing: 'no game',
  'not-published': 'not published',
  captains: 'no captains',
  score: 'no score',
  squads: 'no squads',
};
const STATES: Record<Task['state'], string> = {
  open: 'To do',
  done: 'Done',
  skipped: 'Not needed',
};
/** An old season may miss dozens of games: the first ones are enough to begin with. */
const FIRST_GAMES = 8;

/**
 * Close season (S10.140, GLOSSARY: Закрытие сезона): the list of tasks of a season that is over,
 * the results they keep, and the closing itself. The rules and the names of the tasks come from
 * the server, so a new task needs nothing here.
 */
@Component({
  selector: 'sfl-admin-season-close-page',
  imports: [DateTextPipe, RouterLink, ...KIT],
  providers: [PlayersService, PlayersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tasks {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .task {
      display: grid;
      grid-template-columns: 24px minmax(0, 1fr) auto;
      gap: 4px 12px;
      padding: 14px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .task:first-child {
      border-top: 0;
    }
    .mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: var(--sfl-radius-pill);
      border: 1.5px solid var(--sfl-border);
      color: var(--sfl-muted);
      font: 700 var(--sfl-fs-label) / 1 var(--sfl-font-body);
    }
    .task[data-state='done'] .mark {
      border-color: var(--sfl-accent);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .body {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .body p {
      margin: 0;
    }
    .games {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .games a {
      color: var(--sfl-accent);
      text-decoration: underline;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: flex-end;
      gap: 8px;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin: 0;
    }
    .facts dt {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .facts dd {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
    }
    .journal {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    @media (max-width: 760px) {
      .task {
        grid-template-columns: 24px minmax(0, 1fr);
      }
      .buttons {
        grid-column: 2;
        justify-content: flex-start;
      }
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_SEASON_CLOSE'"
    >
      <sfl-page-head
        [title]="'Close season ' + (chosen() ? label(chosen()!) : '')"
        lead="What to do when a season is over. A closed season keeps its results, and its games and tournament entrants take no changes."
      >
        <label class="k-row">
          <span class="k-muted k-small">Season</span>
          <select
            class="k-select"
            (change)="pick(+$any($event.target).value)"
          >
            @for (s of seasons.choices(); track s) {
              <option
                [value]="s"
                [selected]="s === chosen()"
              >
                {{ label(s) }}
              </option>
            }
          </select>
        </label>
      </sfl-page-head>

      @if (state.closing(); as c) {
        @if (c.closed; as closed) {
          <div
            class="k-callout k-row k-between"
            data-closed
          >
            <span>
              Closed {{ closed.at | sflDate: 'time' }} by {{ closed.by }}
            </span>
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              [disabled]="!!state.busy()"
              (click)="reopen(c)"
            >
              Open again
            </button>
          </div>
        } @else if (!c.ended) {
          <p class="k-callout">
            The season goes on until
            {{ lastDay(c.season) | sflDate: 'weekday' : 'UTC' }}. The list can
            be done after its last game.
          </p>
        }

        <sfl-card [title]="'Tasks · ' + settled() + ' of ' + c.tasks.length">
          <ol class="tasks">
            @for (t of c.tasks; track t.key; let i = $index) {
              <li
                class="task"
                [attr.data-task]="t.key"
                [attr.data-state]="t.state"
              >
                <span
                  class="mark"
                  aria-hidden="true"
                >
                  @if (t.state === 'done') {
                    <sfl-icon
                      name="check"
                      [size]="14"
                    />
                  } @else {
                    {{ i + 1 }}
                  }
                </span>
                <div class="body">
                  <div class="k-row">
                    <strong>{{ t.title }}</strong>
                    <sfl-badge
                      [tone]="t.state === 'done' ? 'outline' : 'muted'"
                    >
                      {{ states[t.state] }}
                    </sfl-badge>
                  </div>
                  <p class="k-small k-muted">{{ t.text }}</p>
                  @if (t.stale) {
                    <p class="k-small">
                      The games or the entrants have changed since: do it again.
                    </p>
                  }
                  @if (t.key === 'games' && c.unfinished.length) {
                    <p class="k-small">
                      {{ c.unfinished.length }}
                      {{ c.unfinished.length === 1 ? 'game' : 'games' }} to
                      finish:
                    </p>
                    <ul class="games k-small">
                      @for (g of firstGames(); track g.number) {
                        <li>
                          <a
                            [routerLink]="g.link | sflPage"
                            [queryParams]="g.query"
                          >
                            Game {{ g.number }}
                          </a>
                          <span class="k-muted">{{ g.problem }}</span>
                        </li>
                      }
                      @if (c.unfinished.length > firstGames().length) {
                        <li class="k-muted">
                          and {{ c.unfinished.length - firstGames().length }}
                          more
                        </li>
                      }
                    </ul>
                  }
                  @if (t.state !== 'open' && (t.by || t.reason)) {
                    <p class="k-small k-muted">
                      {{ t.by }}
                      @if (t.at) {
                        · {{ t.at | sflDate: 'time' }}
                      }
                      @if (t.reason) {
                        · {{ t.reason }}
                      }
                    </p>
                  }
                </div>
                @if (c.ended && !c.closed) {
                  <div class="buttons">
                    @if (runnable(t)) {
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        [variant]="t.state === 'open' ? 'primary' : 'ghost'"
                        [disabled]="!!state.busy()"
                        [attr.aria-label]="doLabel(t) + ': ' + t.title"
                        (click)="state.run(c.season, t.key)"
                      >
                        {{ state.busy() === t.key ? 'Working…' : doLabel(t) }}
                      </button>
                    }
                    @if (t.state === 'open') {
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [disabled]="!!state.busy()"
                        [attr.aria-label]="'Not needed: ' + t.title"
                        (click)="skip(c, t)"
                      >
                        Not needed
                      </button>
                    } @else if (t.state === 'skipped') {
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [disabled]="!!state.busy()"
                        [attr.aria-label]="'Needed after all: ' + t.title"
                        (click)="state.unskip(c.season, t.key)"
                      >
                        Needed after all
                      </button>
                    }
                  </div>
                }
              </li>
            }
          </ol>
          @if (c.ended && !c.closed) {
            <div class="k-row">
              <button
                sflBtn
                type="button"
                [disabled]="settled() < c.tasks.length || !!state.busy()"
                aria-describedby="close-why"
                (click)="close(c)"
              >
                Close season {{ label(c.season) }}
              </button>
              <span
                id="close-why"
                class="k-small k-muted"
              >
                {{
                  settled() < c.tasks.length
                    ? 'Every task is done or marked as not needed first.'
                    : 'Nothing is left. A closed season can be opened again.'
                }}
              </span>
            </div>
          }
        </sfl-card>

        @if (c.tournament || c.statistics) {
          <sfl-card
            title="Results"
            data-results
          >
            <dl class="facts">
              @if (c.tournament; as t) {
                <div data-champion>
                  <dt>Champion of the captains tournament</dt>
                  <dd>
                    <sfl-person-name
                      [of]="t.champion"
                      [text]="t.champion ? name(t.champion) : 'Not decided'"
                    />
                  </dd>
                </div>
              }
              @if (c.statistics; as s) {
                <div data-best>
                  <dt>Best by points, Ancient</dt>
                  <dd>
                    <sfl-people-text
                      [text]="best(s, 'ancient')"
                      [people]="named()"
                    />
                  </dd>
                </div>
                @if (s.leaders.positional.length) {
                  <div>
                    <dt>Best by points, Positional</dt>
                    <dd>
                      <sfl-people-text
                        [text]="best(s, 'positional')"
                        [people]="named()"
                      />
                    </dd>
                  </div>
                }
                <div data-mvp>
                  <dt>MVP of the season</dt>
                  <dd>
                    <sfl-people-text
                      [text]="mvp(s)"
                      [people]="named()"
                    />
                  </dd>
                </div>
              }
            </dl>
            @if (c.tournament?.standings?.length) {
              <div class="k-scroll">
                <table class="k-table">
                  <caption class="k-visually-hidden">
                    The final table of the captains tournament
                  </caption>
                  <thead>
                    <tr>
                      <th>Captain</th>
                      <th class="k-num">Games</th>
                      <th class="k-num">Won</th>
                      <th class="k-num">Draw</th>
                      <th class="k-num">Lost</th>
                      <th class="k-num">Win %</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of c.tournament!.standings; track s.id) {
                      <tr>
                        <td>
                          <sfl-person-name
                            [of]="s.id"
                            [text]="name(s.id)"
                          />
                        </td>
                        <td class="k-num">{{ s.games }}</td>
                        <td class="k-num">{{ s.w }}</td>
                        <td class="k-num">{{ s.d }}</td>
                        <td class="k-num">{{ s.l }}</td>
                        <td class="k-num">{{ s.rate }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </sfl-card>
        }

        @if (c.log.length) {
          <sfl-card
            title="Journal"
            data-journal
          >
            <ol class="journal k-small">
              @for (l of c.log; track l.at) {
                <li>
                  {{ l.at | sflDate: 'time' }} ·
                  {{ l.action === 'closed' ? 'closed' : 'opened again' }} by
                  {{ l.by }}
                  @if (l.reason) {
                    · {{ l.reason }}
                  }
                </li>
              }
            </ol>
          </sfl-card>
        }
      } @else if (state.loading() || !chosen()) {
        <sfl-state kind="loading" />
      } @else {
        <sfl-state
          kind="error"
          title="The list did not load"
          text="Try again in a minute."
        />
      }
    </div>
  `,
})
export class AdminSeasonClosePageComponent {
  protected readonly state = inject(SeasonClosingState);
  protected readonly seasons = inject(SeasonStore);
  private readonly players = inject(PlayersStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  protected readonly label = seasonLabel;
  protected readonly lastDay = lastSaturdayOfSeason;
  protected readonly states = STATES;

  /** `?season=2026`; without it, the season that waits to be closed. */
  readonly season = input<string>();
  /** Stays when the season is closed and nothing waits any more. */
  protected readonly chosen = linkedSignal<
    { asked: number; pending: number | null | undefined },
    number | null
  >({
    source: () => ({
      asked: Number(this.season()),
      pending: this.state.pending(),
    }),
    computation: ({ asked, pending }, before) => {
      if (Number.isInteger(asked) && this.seasons.choices().includes(asked))
        return asked;
      if (before?.value) return before.value;
      return pending === undefined
        ? null
        : (pending ?? lastEndedSeason([], new Date()));
    },
  });

  /** Tasks with nothing left to do. */
  protected readonly settled = computed(
    () =>
      this.state.closing()?.tasks.filter(t => t.state !== 'open').length ?? 0,
  );

  protected readonly firstGames = computed(() => {
    const closing = this.state.closing();
    if (!closing) return [];
    const saturdays = saturdaysOfSeason(closing.season);
    return closing.unfinished
      .slice(0, FIRST_GAMES)
      .map(({ number, problem }) => ({
        number,
        problem: PROBLEMS[problem],
        // No game yet: a new one opens on its Saturday
        link:
          problem === 'missing'
            ? ['/admin/wizard']
            : ['/admin/wizard', closing.season, number],
        query:
          problem === 'missing'
            ? { date: saturdays[number - 1].toISOString().slice(0, 10) }
            : null,
      }));
  });

  protected readonly named = computed(() =>
    [...this.names()].map(([id, name]) => ({ id, name })),
  );
  private readonly names = computed(
    () =>
      new Map(this.players.playersEntities().map(p => [p.id, adminNameOf(p)])),
  );

  constructor() {
    this.state.refresh();
    effect(() => {
      const season = this.chosen();
      if (season) untracked(() => this.state.open(season));
    });
  }

  /** The games are checked, not run; a season that began by itself needs nothing. */
  protected runnable({ key, state, by }: Task): boolean {
    return (
      key !== 'games' && !(key === 'next-season' && state === 'done' && !by)
    );
  }

  protected doLabel({ key, state }: Task): string {
    if (state === 'done') return 'Do again';
    // Done outside the site
    return key === 'forecast' ? 'Mark as done' : 'Do it';
  }

  protected name(id: string): string {
    return this.names().get(id) ?? 'Unknown';
  }

  protected best(
    { players, leaders }: NonNullable<SeasonClosing['statistics']>,
    system: 'ancient' | 'positional',
  ): string {
    const ids = leaders[system];
    if (!ids.length) return '—';
    const points = players.find(p => p.playerId === ids[0])?.[system] ?? 0;
    return `${ids.map(id => this.name(id)).join(', ')} · ${points}`;
  }

  protected mvp({
    players,
    mvp,
  }: NonNullable<SeasonClosing['statistics']>): string {
    if (!mvp.length) return '—';
    const count = players.find(p => p.playerId === mvp[0])?.mvp ?? 0;
    return `${mvp.map(id => this.name(id)).join(', ')} · ${count}`;
  }

  protected pick(season: number) {
    void this.router.navigate([], { queryParams: { season } });
  }

  protected skip(closing: SeasonClosing, task: Task) {
    this.ask(
      {
        title: 'Not needed?',
        text: `"${task.title}" is left out of the closing of ${seasonLabel(closing.season)}.`,
        confirmLabel: 'Not needed',
        reason: { label: 'Why' },
      },
      reason => this.state.skip(closing.season, task.key, String(reason)),
    );
  }

  protected close(closing: SeasonClosing) {
    this.ask(
      {
        title: `Close season ${seasonLabel(closing.season)}?`,
        text: 'Its results are kept. Its games and tournament entrants take no changes until the season is opened again.',
        confirmLabel: 'Close season',
      },
      () => this.state.close(closing.season),
    );
  }

  protected reopen(closing: SeasonClosing) {
    this.ask(
      {
        title: `Open season ${seasonLabel(closing.season)} again?`,
        text: 'Its games and entrants can be changed again. After a change, do the open tasks and close it once more.',
        confirmLabel: 'Open again',
        reason: { label: 'Why' },
      },
      reason => this.state.reopen(closing.season, String(reason)),
    );
  }

  private ask(data: ConfirmDialogData, then: (answer: unknown) => void) {
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe(answer => {
        if (answer) then(answer);
      });
  }
}
