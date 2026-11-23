import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { format } from 'date-fns';
import { catchError, Observable, of } from 'rxjs';
import {
  confirmationRefusal,
  seasonLabel,
  seasonOf,
  seasonStart,
} from '@sfl/domain';
import {
  GameService,
  GamesStore,
  seasonRibbon,
  type IGameDTO,
} from '@entities/game';
import type { RibbonCell } from '@shared/ui/kit';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT } from '@shared/ui/kit';
import {
  checklistOf,
  confirmedBy,
  isSaved,
  waitsFor,
} from '../model/confirm-queue';
import { seasonChoices } from '../model/wizard.state';

/**
 * Publication of the games (S10.35). LIVE (FF_ADMIN_CONFIRM): three views of the season.
 * "All games": every saved game, where an admin revokes a published one.
 * "To confirm": the drafts the signed-in person has not confirmed. "Confirmed by me": the
 * drafts and published games with his confirmation, to take it back or revoke the game.
 * Two different people publish a draft.
 */
const WEEK_MS = 7 * 86_400_000;

/** The two places of the confirmations: the name of who confirmed (me as "you"), or null. */
function slotsOf(g: IGameDTO, me: string | undefined): (string | null)[] {
  const names = (g.confirmations ?? []).map(c =>
    c.accountId === me ? 'you' : (c.name ?? 'someone'),
  );
  return [names[0] ?? null, names[1] ?? null, ...names.slice(2)];
}

/** What comes next for the publication, said to the signed-in person. */
function noteOf(g: IGameDTO, me: string | undefined): string {
  if (g.status === 'published') return 'Published · counts in the ratings';
  const count = g.confirmations?.length ?? 0;
  if (g.confirmations?.some(c => c.accountId === me))
    return 'You confirmed it · waits for a second person';
  if (me && confirmationRefusal(g, me) === 'fillers')
    return 'Waits for someone who did not fill the game';
  if (!waitsFor(g, me)) return 'Waits for the checklist below';
  return count
    ? 'Your confirmation publishes it'
    : 'Your confirmation is the first of two';
}

const STATUS_LABEL: Record<string, string> = {
  new: 'New',
  draft: 'Draft',
  published: 'Published',
  skipped: 'Skipped',
};
const PUBLISHING =
  'A game is published when two different admins or moderators confirm that it is filled in correctly. Until then it is a draft and counts in no rating.';
/** The words of the three views of the menu group Games. */
const VIEWS = {
  all: {
    title: 'All games',
    lead: `Every saved game of the season. ${PUBLISHING}`,
    empty: 'No games yet',
    emptyText: 'The games of this season appear here once saved.',
  },
  todo: {
    title: 'To confirm',
    lead: PUBLISHING,
    empty: 'No games to review right now',
    emptyText:
      'Every draft of this season is confirmed by you or not saved yet. A new draft appears here.',
  },
  mine: {
    title: 'Confirmed by me',
    lead: 'The games you confirmed: a draft waits for a second person, a published game counts in the ratings.',
    empty: 'Nothing confirmed yet',
    emptyText: 'The games of this season you confirm appear here.',
  },
} as const;

@Component({
  selector: 'sfl-admin-confirm-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pub {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px var(--sfl-gap);
      border-radius: var(--sfl-radius);
      border-left: 4px solid var(--sfl-accent);
      background: var(--sfl-surface-2);
    }
    .pub-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .pub-label {
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .pub-body {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px var(--sfl-gap);
    }
    .pub-count {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin: 0;
    }
    .pub-count b {
      font: 700 28px var(--sfl-font-head);
      color: var(--sfl-accent);
      font-variant-numeric: tabular-nums;
    }
    .slots {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .slot {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 28px;
      padding: 0 10px;
      border-radius: var(--sfl-radius-pill);
      border: 1px dashed var(--sfl-muted);
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .slot.filled {
      border: 1px solid var(--sfl-accent);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      font-weight: 700;
    }
    .pub-note {
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-text);
    }
  `,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_ADMIN_CONFIRM'"
    >
      <sfl-page-head
        [title]="text().title"
        [lead]="text().lead"
      />
      @if (view() === 'all') {
        <div class="k-row">
          <label for="season">Season</label>
          <select
            id="season"
            class="k-input"
            [value]="season()"
            (change)="pickSeason($any($event.target).value)"
          >
            @for (s of seasons; track s) {
              <option [value]="s">{{ seasonName(s) }}</option>
            }
          </select>
        </div>
        <sfl-season-ribbon
          [cells]="cells()"
          [selectable]="true"
          [selected]="picked()"
          [label]="'Saturdays of ' + seasonName(season())"
          (picked)="picked.set($event)"
        />
        @if (picked() !== null && !rows().length) {
          <p class="k-hint">
            No game is saved for week {{ picked() }}.
            @if (isAdmin()) {
              <a
                routerLink="/admin/wizard"
                [queryParams]="{ date: dayOf(picked()!) }"
              >
                Fill this week
              </a>
            }
          </p>
        }
      } @else if (loading()) {
        <sfl-state kind="loading" />
      } @else if (!rows().length) {
        <sfl-state
          [title]="text().empty"
          [text]="text().emptyText"
        >
          <a
            sflBtn
            variant="ghost"
            routerLink="/admin/games"
          >
            All games
          </a>
          @if (isAdmin()) {
            <a
              sflBtn
              routerLink="/admin/wizard"
            >
              New game
            </a>
          }
        </sfl-state>
      }
      @for (g of rows(); track g.id) {
        <sfl-card
          flag="FF_ADMIN_CONFIRM"
          [title]="'Game ' + g.number + ' · ' + g.date"
          [state]="
            g.mine || g.published
              ? 'done'
              : g.canConfirm
                ? 'attention'
                : 'default'
          "
        >
          <!-- Over the game: its publication, who confirmed it and what comes next -->
          @if (g.draft || g.published) {
            <section
              class="pub"
              [class.published]="g.published"
              [attr.aria-label]="
                'Publication: ' + g.confirmations + ' of 2 confirmations'
              "
            >
              <div class="pub-head">
                <span class="pub-label">Publication</span>
                <sfl-badge [tone]="g.published ? 'accent' : 'outline'">
                  {{ g.statusLabel }}
                </sfl-badge>
              </div>
              <div class="pub-body">
                <p class="pub-count">
                  <b>{{ g.confirmations }} of 2</b>
                  <span>confirmations</span>
                </p>
                <ul
                  class="slots"
                  aria-label="Who confirmed"
                >
                  @for (slot of g.slots; track $index) {
                    <li
                      class="slot"
                      [class.filled]="slot"
                    >
                      @if (slot) {
                        <sfl-icon
                          name="check"
                          [size]="14"
                        />
                        {{ slot }}
                      } @else {
                        waiting
                      }
                    </li>
                  }
                </ul>
              </div>
              <p class="pub-note">{{ g.pubNote }}</p>
            </section>
          }
          <div class="k-row k-between">
            <b class="k-num">{{ g.score }}</b>
            @if (!g.draft && !g.published) {
              <sfl-badge tone="outline">{{ g.statusLabel }}</sfl-badge>
            }
          </div>
          @if (g.draft) {
            <ul
              class="k-list"
              aria-label="Checklist before confirming"
            >
              @for (c of g.checklist; track c.text) {
                <li>
                  <span aria-hidden="true">{{ c.ok ? '✓' : '✗' }}</span>
                  <span
                    class="k-grow"
                    [class.k-muted]="c.ok"
                  >
                    {{ c.text }}
                  </span>
                  <span class="k-visually-hidden">
                    {{ c.ok ? 'done' : 'not done' }}
                  </span>
                </li>
              }
            </ul>
          }
          @if (g.revokedReason) {
            <p class="k-hint">Revoked: {{ g.revokedReason }}</p>
          }
          <div class="k-row">
            @if (g.fillers) {
              <p class="k-hint">
                You both filled this game: someone who did not fill it confirms
                it.
              </p>
            } @else if (g.draft && !g.mine) {
              <button
                sflBtn
                type="button"
                [disabled]="busy() || !g.ready"
                (click)="confirm(g.id)"
              >
                Confirm: the game is correct
              </button>
            }
            @if (g.mine) {
              <button
                sflBtn
                variant="ghost"
                type="button"
                [disabled]="busy()"
                (click)="unconfirm(g.id)"
              >
                Take my confirmation back
              </button>
            }
            @if (!g.published && isAdmin()) {
              <a
                sflBtn
                variant="ghost"
                [routerLink]="['/admin/wizard', g.season, g.number]"
              >
                Edit
              </a>
            } @else if (!g.published) {
              <!-- The wizard is for admins; a moderator reads the draft on the game page -->
              <a
                sflBtn
                variant="ghost"
                [routerLink]="['/games', g.season, g.number]"
              >
                Review
              </a>
            }
            @if (g.published && isAdmin()) {
              <button
                sflBtn
                variant="danger"
                type="button"
                (click)="revoking.set(revoking() === g.id ? null : g.id)"
              >
                Revoke publication
              </button>
            }
          </div>
          @if (revoking() === g.id) {
            <form
              class="k-col"
              (submit)="$event.preventDefault(); revoke(g.id)"
            >
              <p class="k-small">
                The game goes back to a draft and leaves every rating; the
                statistics of its players are recalculated. Photos and comments
                stay.
              </p>
              <div class="k-field">
                <label [attr.for]="'number-' + g.id">
                  Type the number of the game ({{ g.number }}) to confirm
                </label>
                <input
                  class="k-input"
                  inputmode="numeric"
                  [id]="'number-' + g.id"
                  [value]="typed()"
                  (input)="typed.set($any($event.target).value)"
                />
              </div>
              <div class="k-field">
                <label [attr.for]="'reason-' + g.id">Reason (required)</label>
                <textarea
                  class="k-textarea"
                  [id]="'reason-' + g.id"
                  maxlength="500"
                  [value]="reason()"
                  (input)="reason.set($any($event.target).value)"
                ></textarea>
              </div>
              <div class="k-row">
                <button
                  sflBtn
                  variant="danger"
                  type="submit"
                  [disabled]="
                    busy() ||
                    reason().trim().length < 3 ||
                    typed().trim() !== '' + g.number
                  "
                >
                  Revoke
                </button>
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  (click)="revoking.set(null)"
                >
                  Keep it published
                </button>
              </div>
            </form>
          }
        </sfl-card>
      }
    </div>
  `,
})
export class AdminConfirmPageComponent {
  private readonly games = inject(GamesStore);
  private readonly service = inject(GameService);
  private readonly auth = inject(AuthService);
  private readonly notify = injectNotifier();
  /** The view, from the data of the route: the drafts to confirm or the games I confirmed. */
  // The router binds a route without this data as undefined: that route is "To confirm"
  readonly view = input<
    'todo' | 'mine' | 'all',
    'todo' | 'mine' | 'all' | undefined
  >('todo', { transform: v => v ?? 'todo' });
  protected readonly text = computed(() => VIEWS[this.view()]);

  // "All games": one season at a time, as a ribbon of its Saturdays
  protected readonly seasons = seasonChoices(new Date());
  protected readonly seasonName = seasonLabel;
  protected readonly season = signal(seasonOf(new Date()));
  protected readonly picked = signal<number | null>(null);
  private readonly seasonGames = signal<readonly IGameDTO[]>([]);
  protected readonly cells = computed((): RibbonCell[] => {
    const me = this.auth.user()?.id;
    const byNumber = new Map(this.seasonGames().map(g => [g.number, g]));
    return seasonRibbon(this.seasonGames(), this.season(), new Date()).map(
      c => {
        const g = byNumber.get(c.number);
        // Saved but not ready for the confirmations: still being filled, as in the wizard
        const filling =
          g?.status === 'new' ||
          (g?.status === 'draft' && !checklistOf(g).every(x => x.ok));
        if (filling) return { ...c, state: 'new', mark: 'filling' };
        if (g && waitsFor(g, me))
          return { ...c, state: 'confirm', mark: 'check' };
        return c;
      },
    );
  });

  protected readonly isAdmin = this.auth.isAdmin;
  protected readonly loading = this.games.loading;
  protected readonly busy = signal(false);
  protected readonly revoking = signal<string | null>(null);
  protected readonly reason = signal('');
  protected readonly typed = signal('');

  constructor() {
    effect(() => {
      if (this.view() === 'all') this.load(this.season());
    });
  }

  protected pickSeason(value: string) {
    this.season.set(Number(value));
    this.picked.set(null);
  }

  /** The Saturday of a week of the chosen season, for the wizard: `2026-01-24`. */
  protected dayOf(week: number) {
    const day = new Date(
      seasonStart(this.season()).getTime() + (week - 1) * WEEK_MS,
    );
    return day.toISOString().slice(0, 10);
  }

  private load(season: number) {
    this.service
      .find({ season })
      .pipe(catchError(() => of([])))
      .subscribe(games => this.seasonGames.set(games));
  }

  protected readonly rows = computed(() => {
    const me = this.auth.user()?.id;
    const all = this.view() === 'all';
    const source = all
      ? this.seasonGames().filter(g => g.number === this.picked())
      : this.games.gamesEntities();
    return source
      .filter(g => {
        const mine = !!me && !!g.confirmations?.some(c => c.accountId === me);
        if (all) return isSaved(g);
        if (this.view() === 'mine') return confirmedBy(g, me);
        return g.status === 'draft' && !mine;
      })
      .slice()
      .sort((a, b) => b.number - a.number)
      .map(g => ({
        id: g.id,
        number: g.number,
        season: g.season,
        status: g.status,
        statusLabel: STATUS_LABEL[g.status] ?? g.status,
        published: g.status === 'published',
        date: format(g.playedAt, 'EEE d MMM'),
        score: `${g.metadata?.scoreFirstDraft ?? 0} : ${g.metadata?.scoreSecondDraft ?? 0}`,
        confirmations: g.confirmations?.length ?? 0,
        mine: !!me && !!g.confirmations?.some(c => c.accountId === me),
        slots: slotsOf(g, me),
        fillers:
          g.status === 'draft' &&
          !!me &&
          confirmationRefusal(g, me) === 'fillers',
        revokedReason: g.status === 'draft' ? g.revoked?.reason : undefined,
        draft: g.status === 'draft',
        checklist: checklistOf(g),
        ready: checklistOf(g).every(c => c.ok),
        /** Ready and waiting for the signed-in person: the card calls for it. */
        canConfirm: waitsFor(g, me),
        pubNote: noteOf(g, me),
      }));
  });

  protected confirm(id: string) {
    this.run(this.service.confirm(id), 'Confirmed');
  }

  protected unconfirm(id: string) {
    this.run(this.service.unconfirm(id), 'Confirmation taken back');
  }

  protected revoke(id: string) {
    this.run(
      this.service.revoke(id, this.reason().trim()),
      'Publication revoked',
    );
    this.revoking.set(null);
    this.reason.set('');
    this.typed.set('');
  }

  private run(request: Observable<unknown>, done: string) {
    this.busy.set(true);
    request.pipe(toResult()).subscribe(result => {
      this.busy.set(false);
      result.match({
        ok: () => {
          this.notify.success(done);
          this.games.initGamesStore({ season: new Date().getFullYear() });
          if (this.view() === 'all') this.load(this.season());
        },
        err: error => this.notify.error(error),
      });
    });
  }
}

/** DUMMY (FF_ADMIN_PROCESS): queue of old games with notes (S10.40). */
@Component({
  selector: 'sfl-admin-process-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_ADMIN_PROCESS'"
    >
      <sfl-page-head
        title="Process games"
        lead="Turn the notes of old games into filled games. Statistics have been kept since 2011."
      >
        <button
          sflBtn
          type="button"
        >
          Process the next one
        </button>
      </sfl-page-head>
      <div class="k-grid-sm">
        <sfl-stat
          label="Processed"
          value="412"
          sub="of 790"
        />
        <sfl-stat
          label="Waiting"
          value="378"
        />
        <sfl-stat
          label="Skipped weeks"
          value="9"
        />
      </div>
      <sfl-card
        flag="FF_ADMIN_PROCESS"
        title="Saturdays by year"
      >
        <sfl-bars
          [bars]="years"
          [height]="100"
          label="Processed Saturdays by year"
        />
        <p class="k-hint">1980–2010: no statistics kept.</p>
      </sfl-card>
      <sfl-card
        flag="FF_ADMIN_PROCESS"
        title="Queue"
      >
        <ul class="k-list">
          @for (g of queue; track g.no) {
            <li>
              <span class="k-muted k-small">{{ g.date }}</span>
              <b>Saturday {{ g.no }}</b>
              <span class="k-grow k-small k-muted">{{ g.note }}</span>
              <sfl-badge [tone]="g.st === 'Waiting' ? 'outline' : 'accent'">
                {{ g.st }}
              </sfl-badge>
              <button
                sflBtn
                size="sm"
                type="button"
              >
                Process
              </button>
            </li>
          }
        </ul>
      </sfl-card>
    </div>
  `,
})
export class AdminProcessPageComponent {
  protected readonly years = [
    2011, 2013, 2015, 2017, 2019, 2021, 2023, 2025,
  ].map((y, i) => ({
    v: 20 + i * 4,
    win: y > 2018,
    label: String(y).slice(2),
  }));
  protected readonly queue = [
    {
      date: '14 Nov 2015',
      no: 46,
      note: 'HONDA 5 : 5 BMW. Wolf equalised…',
      st: 'Waiting',
    },
    { date: '7 Nov 2015', no: 45, note: 'Rain, 8 players', st: 'Waiting' },
    { date: '31 Oct 2015', no: 44, note: 'Processed', st: 'Processed' },
  ];
}
