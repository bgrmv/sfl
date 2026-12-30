import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, type Observable, of } from 'rxjs';
import {
  confirmationRefusal,
  friendlyDay,
  isFriendly,
  openTodos,
  placeInSeason,
  seasonLabel,
  sendsBack,
  statusAfterConfirmation,
} from '@sfl/domain';
import {
  GameService,
  GamesStore,
  MissingGamesStore,
  SeasonStore,
  scoreLine,
  ScoreLineComponent,
  scoreSides,
  seasonRibbon,
  type IGameDTO,
} from '@entities/game';
import {
  PlayersService,
  PlayersStore,
  adminNickname,
  adminNameOf,
} from '@entities/player';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { TableQuery } from '@shared/lib/table-query';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  FeatureService,
  KIT,
  ribbonLabel,
  steadyLoading,
  type RibbonCell,
} from '@shared/ui/kit';
import {
  authorOf,
  checklistOf,
  isOnReview,
  isSaved,
  toCheckOf,
  waitsFor,
} from '../model/confirm-queue';
import {
  GAMES_SHOWS,
  GAMES_VIEWS,
  seasonItems,
  shows,
  showOf,
  viewOf,
  type GameMark,
  type GamesShow,
  type GamesView,
  todayItem,
  workSections,
  type WorkSection,
} from '../model/games-view';
import { AdminGamesListComponent } from './admin-games-list';
import { RevokeFormComponent } from './revoke-form';
import { SeasonCloseBannerComponent } from './season-close-banner';
import { closersOf, toCheckText } from '../model/to-check';
import { OpenTodosComponent, type TodoClose } from './open-todos';
import { gameName } from '@shared/lib/game-name';
import { dayText } from '@shared/lib/dates';

/**
 * Games of the working season (S10.120, publication S10.35). LIVE (FF_ADMIN_PAGE_GAMES): one
 * list in three views, a table, a calendar and cards, with the same filters; the missing
 * Saturdays (FF_ADMIN_MISSING) are part of it. Two different people publish a draft.
 */

/** The two places of the confirmations: the name of who confirmed (me as "you"), or null. */
function slotsOf(g: IGameDTO, me: string | undefined): (string | null)[] {
  const names = (g.confirmations ?? []).map(c =>
    c.accountId === me ? 'you' : (c.name ?? 'someone'),
  );
  // One person publishes a friendly game (S10.227)
  if (isFriendly(g)) return [names[0] ?? null];
  return [names[0] ?? null, names[1] ?? null, ...names.slice(2)];
}

/** What comes next for the publication, said to the signed-in person (S10.142). */
function noteOf(g: IGameDTO, me: string | undefined): string {
  if (g.status === 'published')
    return isFriendly(g)
      ? 'Published · counts for nothing in the league'
      : 'Published · counts in the ratings';
  if (g.confirmations?.some(c => c.accountId === me))
    return authorOf(g) === me
      ? 'You sent it to review · waits for another person'
      : 'You confirmed it · waits for the creator';
  const refusal = me ? confirmationRefusal(g, me) : null;
  if (refusal === 'todos')
    return `Still to check: ${toCheckText(toCheckOf(g))}. Closed by ${closersOf(g.todos, me)}`;
  if (refusal === 'author-first')
    return 'Waits for its creator to confirm it and send it to review';
  if (!waitsFor(g, me)) return `Still to check: ${toCheckText(toCheckOf(g))}`;
  if (me && sendsBack(g, me))
    return 'You changed it: send it back, its creator looks and publishes';
  return me && statusAfterConfirmation(g, me) === 'published'
    ? 'Your confirmation publishes it'
    : 'Your confirmation sends it to review';
}

/** Who created the draft, for the card; nothing when the author is not known. */
function createdByLabel(g: IGameDTO, me: string | undefined) {
  const author = authorOf(g);
  if (!author) return undefined;
  return author === me ? 'Created by you' : 'Created by another person';
}

const STATUS_LABEL: Record<string, string> = {
  new: 'New',
  draft: 'Draft',
  review: 'To review',
  published: 'Published',
  skipped: 'Skipped',
};
const PUBLISHING =
  'The creator confirms a filled game and sends it to review; the confirmation of another person publishes it. Until then it counts in no rating.';
/** The states in the order of the legend, for the filter of the status. */
const MARKS: readonly GameMark[] = [
  'played',
  'confirm',
  'draft',
  'new',
  'missed',
  'skipped',
];

@Component({
  selector: 'sfl-admin-games-page',
  imports: [
    RouterLink,
    NgTemplateOutlet,
    AdminGamesListComponent,
    OpenTodosComponent,
    RevokeFormComponent,
    SeasonCloseBannerComponent,
    ScoreLineComponent,
    ...KIT,
  ],
  providers: [PlayersService, PlayersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The day and the month stay on one line on a phone (S10.175) */
    .date {
      min-width: 124px;
    }
    .tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .show {
      width: auto;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: var(--sfl-gap);
      align-items: start;
    }
    /* The state of a row: a band of its colour on the left, as the cell of the ribbon */
    tr[data-mark] td:first-child {
      box-shadow: inset 4px 0 0 var(--mark, transparent);
    }
    tr[data-mark='played'] {
      --mark: var(--sfl-team-yellow);
    }
    tr[data-mark='confirm'],
    tr[data-mark='new'],
    tr[data-mark='draft'] {
      --mark: var(--sfl-accent);
    }
    tr[data-mark='missed'],
    tr[data-mark='skipped'] {
      --mark: var(--sfl-border);
    }
    tr[data-mark='missed'] td,
    tr[data-mark='skipped'] td {
      color: var(--sfl-muted);
    }
    tr[aria-busy='true'] {
      opacity: 0.6;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 6px;
    }
    .missing {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: var(--sfl-gap);
      border: 1px dashed var(--sfl-muted);
      border-radius: var(--sfl-radius);
    }
    .missing h2 {
      margin: 0;
      font: 700 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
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
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font-weight: 700;
    }
    .pub-by {
      margin: 0;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    .pub-note {
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-text);
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_GAMES'"
    >
      <sfl-page-head
        title="Games"
        [lead]="lead()"
      >
        @if (canEdit()) {
          <a
            *sflPage="'/admin/wizard'"
            sflBtn
            routerLink="/admin/wizard"
          >
            New game
          </a>
        }
      </sfl-page-head>
      <sfl-season-close-banner />
      <div class="tools">
        <sfl-segmented
          label="View"
          [options]="viewLabels"
          [icons]="viewIcons"
          [value]="viewLabel()"
          (changed)="pickView($event)"
        />
        @if (listed()) {
          <select
            class="k-select show"
            data-show
            aria-label="Show"
            (change)="showKey($any($event.target).value)"
          >
            @for (o of showOptions(); track o.key) {
              <option
                [value]="o.key"
                [selected]="o.key === filter()"
              >
                {{ o.label }} ({{ o.count }})
              </option>
            }
          </select>
        } @else if (current() !== 'calendar') {
          <sfl-segmented
            label="Show"
            [options]="showLabels()"
            [value]="showLabel()"
            (changed)="pickShow($event)"
          />
        }
      </div>
      @if (current() !== 'calendar' && !listed()) {
        <div class="tools">
          <sfl-filter-bar [query]="query" />
          @if (current() === 'cards') {
            <sfl-sort-select [query]="query" />
          }
        </div>
      }

      @if (loading()) {
        @switch (current()) {
          @case ('table') {
            <sfl-state
              kind="loading"
              [rows]="6"
              [columns]="['Game:short', 'Date', 'Score', 'Status', 'Actions']"
            />
          }
          @case ('calendar') {
            <sfl-state
              kind="loading"
              layout="grid"
              [rows]="3"
            />
          }
          @default {
            <sfl-state
              kind="loading"
              layout="cards"
              [rows]="6"
            />
          }
        }
      } @else if (current() === 'calendar') {
        <sfl-season-ribbon
          [cells]="cells()"
          [label]="'Saturdays of ' + seasonName(season())"
        />
      } @else if (listed() && workItems().length) {
        <sfl-admin-games-list
          [items]="workItems()"
          [season]="season()"
          [nameOf]="nameOf()"
          [nickOf]="nickOf()"
          [busy]="busy()"
          [only]="workParts()"
          [allMissing]="filter() === 'missing'"
          (confirmed)="confirm($event)"
          (unconfirmed)="unconfirm($event)"
          (revoked)="revoke($event.id, $event.reason)"
          (todoClosed)="closeTodo($event.id, $event.close)"
        />
        <p class="k-hint">{{ publishing }}</p>
      } @else {
        <sfl-ribbon-legend
          [states]="marks()"
          label="What the states look like"
        />
        @if (!rows().length) {
          <sfl-state
            icon="games"
            [title]="items().length ? 'No games match' : 'No games saved yet'"
            [text]="
              items().length
                ? 'Another filter shows them.'
                : 'The games of this season appear here once saved.'
            "
          >
            @if (canEdit()) {
              <a
                *sflPage="'/admin/wizard'"
                sflBtn
                routerLink="/admin/wizard"
              >
                New game
              </a>
            }
          </sfl-state>
        } @else if (current() === 'table') {
          <div
            class="k-scroll"
            data-season-table
          >
            <table class="k-table">
              <caption class="k-visually-hidden">
                Games of {{ seasonName(season()) }} with their status
              </caption>
              <thead>
                <tr>
                  <th
                    sflSortKey="number"
                    [query]="query"
                  >
                    Game
                  </th>
                  <th
                    sflSortKey="ts"
                    [query]="query"
                  >
                    Date
                  </th>
                  <th>Score</th>
                  <th
                    sflSortKey="status"
                    [query]="query"
                  >
                    Status
                  </th>
                  <th class="r">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (r of rows(); track r.key) {
                  <tr
                    [attr.data-mark]="r.mark"
                    [attr.data-status]="r.statusKey"
                    [attr.aria-busy]="r.id && busy() === r.id ? 'true' : null"
                  >
                    <td>{{ gameName(r.no) }}</td>
                    <td class="k-muted date">{{ r.date }}</td>
                    <td>
                      @if (r.sides; as sides) {
                        <sfl-score-line [of]="sides" />
                      } @else {
                        —
                      }
                    </td>
                    <td>
                      <sfl-ribbon-mark
                        [state]="r.mark"
                        [text]="r.mark === 'played' ? r.score : null"
                      />
                    </td>
                    <td class="r">
                      <div class="actions">
                        @if (!r.game) {
                          @if (canEdit()) {
                            <a
                              *sflPage="'/admin/wizard'"
                              sflBtn
                              size="sm"
                              variant="secondary"
                              routerLink="/admin/wizard"
                              [queryParams]="{ date: r.iso }"
                              [attr.aria-label]="'Fill game ' + r.no"
                            >
                              Fill
                            </a>
                          }
                        } @else if (r.statusKey !== 'skipped') {
                          @if (r.asked) {
                            <button
                              sflBtn
                              size="sm"
                              variant="ghost"
                              type="button"
                              data-todos-toggle
                              [attr.aria-expanded]="reading() === r.id"
                              [attr.aria-controls]="
                                reading() === r.id ? 'todos-' + r.id : null
                              "
                              (click)="
                                reading.set(reading() === r.id ? null : r.id!)
                              "
                            >
                              {{ r.asked }} to check
                              <span class="k-visually-hidden">
                                in {{ r.name }}
                              </span>
                            </button>
                          }
                          <a
                            *sflPage="['/games/details', r.season, r.no]"
                            sflBtn
                            size="sm"
                            variant="ghost"
                            [routerLink]="['/games/details', r.season, r.no]"
                            [attr.aria-label]="'Review ' + r.name"
                          >
                            Review
                          </a>
                          @if (canEdit() || (r.toVote && isModerator())) {
                            <a
                              *sflPage="['/admin/wizard', r.season, r.no]"
                              sflBtn
                              size="sm"
                              variant="secondary"
                              [routerLink]="['/admin/wizard', r.season, r.no]"
                              [attr.aria-label]="
                                (canEdit() ? 'Edit ' : 'Check ') + r.name
                              "
                            >
                              {{ canEdit() ? 'Edit' : 'Check' }}
                            </a>
                          }
                          @if (isModerator() && r.toVote) {
                            <button
                              sflBtn
                              size="sm"
                              type="button"
                              [disabled]="!!busy() || r.mark !== 'confirm'"
                              [title]="r.note"
                              [attr.aria-label]="
                                'Confirm ' + r.name + ': ' + r.note
                              "
                              (click)="confirm(r.id!)"
                            >
                              {{
                                r.back
                                  ? 'Send back'
                                  : r.friendly
                                    ? 'Publish'
                                    : 'Confirm'
                              }}
                            </button>
                          }
                        }
                      </div>
                    </td>
                  </tr>
                  @if (r.asked && reading() === r.id) {
                    <tr [id]="'todos-' + r.id">
                      <td colspan="5">
                        <sfl-open-todos
                          [game]="r.game!"
                          [busy]="!!busy()"
                          (closed)="closeTodo(r.id!, $event)"
                        />
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="cards">
            @for (r of rows(); track r.key) {
              <ng-container
                [ngTemplateOutlet]="r.game ? gameCard : missingCard"
                [ngTemplateOutletContext]="{ $implicit: r.item }"
              />
            }
          </div>
        }
      }
    </div>

    <ng-template
      #missingCard
      let-i
    >
      <article
        class="missing"
        [attr.data-missing]="i.number"
      >
        <h2>Game {{ i.number }} · {{ dateOf(i.iso) }}</h2>
        <sfl-ribbon-mark
          state="missed"
          label="Missing: no game saved"
        />
        @if (canEdit()) {
          <a
            *sflPage="'/admin/wizard'"
            sflBtn
            variant="secondary"
            routerLink="/admin/wizard"
            [queryParams]="{ date: i.iso }"
          >
            Fill this week
          </a>
        }
      </article>
    </ng-template>

    <ng-template
      #gameCard
      let-i
    >
      @let g = card(i.game);
      <sfl-card
        flag="FF_ADMIN_PAGE_GAMES"
        [title]="gameName(g.number) + ' · ' + g.date"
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
            [attr.aria-label]="
              'Publication: ' +
              g.confirmations +
              ' of ' +
              g.needed +
              ' confirmations'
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
                <b>{{ g.confirmations }} of {{ g.needed }}</b>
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
            @if (g.createdBy) {
              <p class="pub-by">{{ g.createdBy }}</p>
            }
          </section>
        }
        <div class="k-row k-between">
          <b class="k-num"><sfl-score-line [of]="g.sides" /></b>
          <sfl-ribbon-mark [state]="i.mark" />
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
        @if (g.asked) {
          <sfl-open-todos
            [game]="i.game"
            [busy]="!!busy()"
            (closed)="closeTodo(g.id, $event)"
          />
        }
        @if (g.revokedReason) {
          <p class="k-hint">Revoked: {{ g.revokedReason }}</p>
        }
        <div class="k-row">
          @if (g.draft && !g.mine && isModerator()) {
            <button
              sflBtn
              type="button"
              [disabled]="!!busy() || !g.canConfirm"
              [title]="g.pubNote"
              (click)="confirm(g.id)"
            >
              {{
                g.back
                  ? 'Send back to the author'
                  : g.friendly
                    ? 'Publish'
                    : g.status === 'review'
                      ? 'Confirm: the game is correct'
                      : 'Confirm and send to review'
              }}
            </button>
          }
          @if (g.mine) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="!!busy()"
              (click)="unconfirm(g.id)"
            >
              Take my confirmation back
            </button>
          }
          @if (g.status !== 'skipped') {
            <a
              *sflPage="['/games/details', g.season, g.number]"
              sflBtn
              variant="ghost"
              [routerLink]="['/games/details', g.season, g.number]"
            >
              Review
            </a>
          }
          @if (!g.published && (canEdit() || isModerator())) {
            <a
              *sflPage="['/admin/wizard', g.season, g.number]"
              sflBtn
              variant="secondary"
              [routerLink]="['/admin/wizard', g.season, g.number]"
            >
              {{ canEdit() ? 'Edit' : 'Check' }}
            </a>
          }
          @if (g.published && isModerator() && workFirst()) {
            <sfl-more-menu
              [label]="'More actions for game ' + g.number"
              [items]="revokeItem"
              (picked)="revoking.set(g.id)"
            />
          } @else if (g.published && isModerator()) {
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
          <sfl-revoke-form
            [game]="i.game"
            [busy]="!!busy()"
            (revoked)="revoke(g.id, $event)"
            (cancelled)="revoking.set(null)"
          />
        }
      </sfl-card>
    </ng-template>
  `,
})
export class AdminGamesPageComponent {
  private readonly games = inject(GamesStore);
  private readonly missing = inject(MissingGamesStore);
  private readonly players = inject(PlayersStore);
  private readonly service = inject(GameService);
  private readonly auth = inject(AuthService);
  private readonly features = inject(FeatureService);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();
  protected readonly nameOf = computed(() => {
    const names = new Map(
      this.players.playersEntities().map(p => [p.id, adminNameOf(p)]),
    );
    return (id: string) => names.get(id);
  });
  /** The nicknames, for the search only. */
  protected readonly nickOf = computed(() => {
    const names = new Map(
      this.players.playersEntities().map(p => [p.id, adminNickname(p)]),
    );
    return (id: string) => names.get(id);
  });

  /** `?view=` and `?show=` of the address; the router binds a missing one as undefined. */
  readonly view = input<string | undefined>();
  readonly show = input<string | undefined>();
  protected readonly current = computed<GamesView>(() => viewOf(this.view()));
  protected readonly filter = computed<GamesShow>(() => {
    const show = showOf(this.show());
    return show === 'missing' && !this.canMissing() ? 'all' : show;
  });

  protected readonly seasonName = seasonLabel;
  protected readonly gameName = gameName;
  private readonly seasonStore = inject(SeasonStore);
  protected readonly season = this.seasonStore.season;
  private readonly me = computed(() => this.auth.user()?.id);

  /** The wizard edits for an editor or the admin; a moderator checks there, confirms and revokes (ADR 0030). */
  protected readonly canEdit = computed(() => this.auth.can('games.edit'));
  protected readonly isModerator = computed(() =>
    this.auth.can('games.confirm'),
  );
  /** The missing Saturdays are asked only by those the server answers (S10.103). */
  private readonly canMissing = computed(
    () =>
      this.auth.can('games.missing') && this.features.isOn('FF_ADMIN_MISSING'),
  );

  protected readonly publishing = PUBLISHING;
  protected readonly lead = computed(() => {
    const season = seasonLabel(this.season());
    if (!this.listed()) return `Every game of ${season}. ${PUBLISHING}`;
    if (this.loading()) return `Every game of ${season}`;
    const count = (key: WorkSection) =>
      workSections(this.itemsWithToday()).find(s => s.key === key)?.items
        .length ?? 0;
    const work = count('work');
    return `${season}: ${work} ${work === 1 ? 'needs' : 'need'} work, ${count('published')} ${count('published') === 1 ? 'is' : 'are'} published`;
  });

  /** The store keeps the old season until the new one comes: that is loading, not data. */
  private readonly ownSeason = computed(() =>
    this.games.gamesEntities().every(g => g.season === this.season()),
  );
  protected readonly loading = steadyLoading(
    computed(
      () =>
        (this.games.loading() && !this.ownSeason()) ||
        (this.canMissing() && !this.missing.loaded()),
    ),
  );

  private readonly saved = computed(() =>
    this.games.gamesEntities().filter(isSaved),
  );
  /**
   * The friendly games of the season stand between the Saturdays (S10.228). The store keeps the
   * league only: the ribbon, the calendar and the missing weeks are of it.
   */
  private readonly friendlyRead = signal(0);
  private readonly friendly = signal<readonly IGameDTO[]>([]);
  private readonly loadFriendly = effect(onCleanup => {
    this.friendlyRead();
    const season = this.season();
    const sub = this.service
      .find({ season, kind: 'friendly' })
      .pipe(catchError(() => of<IGameDTO[]>([])))
      .subscribe(games => this.friendly.set(games));
    onCleanup(() => sub.unsubscribe());
  });
  private reload() {
    this.games.initGamesStore({ season: this.season() });
    this.friendlyRead.update(n => n + 1);
  }
  private readonly missingNumbers = computed(() =>
    this.canMissing()
      ? (this.missing.seasons().find(s => s.season === this.season())
          ?.numbers ?? [])
      : [],
  );
  protected readonly items = computed(() =>
    seasonItems(
      [...this.saved(), ...this.friendly()],
      this.missingNumbers(),
      this.season(),
      this.me(),
    ),
  );

  // ---- the list with what needs work first (S10.197); without its flag the former table
  protected readonly workFirst = computed(() =>
    this.features.isOn('FF_ADMIN_GAMES_QUEUE'),
  );
  protected readonly listed = computed(
    () => this.workFirst() && this.current() === 'table',
  );
  /** With the Saturday of today, for those who may start its game. */
  private readonly itemsWithToday = computed(() => {
    const items = this.items();
    const today = this.canEdit()
      ? todayItem(this.saved(), this.season(), new Date())
      : null;
    return today && !items.some(i => i.number === today.number)
      ? [...items, today]
      : items;
  });
  protected readonly workItems = computed(() => {
    const show = this.filter();
    return show === 'all'
      ? this.itemsWithToday()
      : this.items().filter(i => shows(i, show, this.me()));
  });
  protected readonly workParts = computed((): WorkSection[] | null => {
    const show = this.filter();
    if (show === 'all') return null;
    return show === 'published' ? ['published'] : ['work'];
  });

  // ---- the view and the filter in the address
  protected readonly viewLabels = GAMES_VIEWS.map(v => v.label);
  protected readonly viewIcons = Object.fromEntries(
    GAMES_VIEWS.map(v => [v.label, v.icon]),
  );
  protected readonly viewLabel = computed(
    () => GAMES_VIEWS.find(v => v.key === this.current())!.label,
  );
  protected pickView(label: string) {
    const key = GAMES_VIEWS.find(v => v.label === label)?.key;
    this.navigate({ view: key === 'table' ? null : key });
  }
  protected readonly showOptions = computed(() =>
    GAMES_SHOWS.filter(s => s.key !== 'missing' || this.canMissing()).map(s => {
      const count = this.items().filter(i => shows(i, s.key, this.me())).length;
      return { ...s, count, text: `${s.label} ${count}` };
    }),
  );
  protected readonly showLabels = computed(() =>
    this.showOptions().map(s => s.text),
  );
  protected readonly showLabel = computed(
    () => this.showOptions().find(s => s.key === this.filter())?.text ?? '',
  );
  protected pickShow(text: string) {
    this.showKey(this.showOptions().find(s => s.text === text)?.key);
  }
  protected showKey(key: string | undefined) {
    this.navigate({ show: key === 'all' ? null : key });
  }
  private navigate(queryParams: Record<string, string | null | undefined>) {
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  // ---- table and cards: one list, filtered and sorted the same way
  protected readonly query = new TableQuery(
    [
      { key: 'number', label: 'Game', type: 'number' },
      {
        key: 'status',
        label: 'Status',
        type: 'choice',
        options: MARKS.map(ribbonLabel),
      },
    ],
    { key: 'number', dir: 'asc' },
  );
  protected readonly rows = computed(() => {
    const me = this.me();
    const show = this.filter();
    return this.query.apply(
      this.items()
        .filter(i => shows(i, show, me))
        .map(i => ({
          key: i.game?.id ?? `missing-${i.number}`,
          id: i.game?.id,
          item: i,
          game: i.game,
          // To sort by; the row is named by `no`
          number: placeInSeason(i.number),
          no: i.number,
          friendly: !!friendlyDay(i.number),
          name: friendlyDay(i.number)
            ? `the friendly game of ${this.dateOf(i.iso)}`
            : `game ${i.number}`,
          season: this.season(),
          iso: i.iso,
          ts: i.game ? new Date(i.game.playedAt).getTime() : Date.parse(i.iso),
          date: this.dateOf(i.game?.playedAt ?? i.iso),
          score: i.game ? scoreLine(i.game, this.nameOf()) : '—',
          sides: i.game ? scoreSides(i.game, this.nameOf()) : null,
          mark: i.mark,
          status: ribbonLabel(i.mark),
          statusKey: i.game?.status ?? 'missing',
          toVote: !!i.game && isOnReview(i.game),
          asked: i.game ? this.askedOf(i.game) : 0,
          note: i.game ? noteOf(i.game, me) : '',
          back: !!i.game && !!me && sendsBack(i.game, me),
        })),
    );
  });
  /** The states the list has, for its legend. */
  protected readonly marks = computed(() => this.rows().map(r => r.mark));

  // ---- the calendar
  /** A cell opens the wizard: Edit for a saved game, Fill for a missing week (as the table). */
  protected readonly cells = computed((): RibbonCell[] => {
    const items = new Map(this.items().map(i => [i.number, i]));
    const edit = this.canEdit();
    return seasonRibbon(
      this.saved(),
      this.season(),
      new Date(),
      this.nameOf(),
    ).map((c): RibbonCell => {
      const item = items.get(c.number);
      const mark = item?.mark;
      const cell: RibbonCell =
        mark === 'new'
          ? { ...c, state: 'new', mark: 'to finish' }
          : mark === 'confirm'
            ? { ...c, state: 'confirm', mark: 'your turn' }
            : c;
      if (!item) return cell;
      if (
        !edit &&
        (!this.isModerator() || !item.game || !isOnReview(item.game))
      )
        return cell;
      if (!item.game)
        return { ...cell, link: '/admin/wizard', query: { date: item.iso } };
      if (mark === 'skipped') return cell;
      return {
        ...cell,
        link: `/admin/wizard/${item.game.season}/${item.number}`,
      };
    });
  });

  protected readonly busy = signal<string | null>(null);
  /** The game whose open items are shown under its row of the table (S10.100). */
  protected readonly reading = signal<string | null>(null);
  protected readonly revoking = signal<string | null>(null);
  /** Behind the three dots of a card, as in the list (S10.197). */
  protected readonly revokeItem = [
    { key: 'revoke', label: 'Revoke publication', danger: true },
  ];

  protected dateOf(at: string | Date) {
    return dayText(at);
  }

  private readonly todosOn = computed(() =>
    this.features.isOn('FF_ADMIN_TODO'),
  );
  /** The open questions and comments of a game that is not published yet. */
  private askedOf(g: IGameDTO) {
    return this.todosOn() && isOnReview(g) ? openTodos(g.todos) : 0;
  }

  protected closeTodo(gameId: string, { id, reason }: TodoClose) {
    this.run(
      gameId,
      this.service.patchTodo(gameId, id, {
        done: true,
        ...(reason ? { reason } : {}),
      }),
      'Item closed',
    );
  }

  /** What a card of a game shows. */
  protected card(g: IGameDTO) {
    const me = this.me();
    return {
      id: g.id,
      number: g.number,
      season: g.season,
      status: g.status,
      statusLabel: STATUS_LABEL[g.status] ?? g.status,
      published: g.status === 'published',
      date: this.dateOf(g.playedAt),
      sides: scoreSides(g, this.nameOf()),
      confirmations: g.confirmations?.length ?? 0,
      friendly: isFriendly(g),
      needed: isFriendly(g) ? 1 : 2,
      mine: !!me && !!g.confirmations?.some(c => c.accountId === me),
      slots: slotsOf(g, me),
      revokedReason: g.status === 'draft' ? g.revoked?.reason : undefined,
      /** Not published yet: a draft or a game on review (S10.142). */
      draft: g.status === 'draft' || g.status === 'review',
      asked: this.askedOf(g),
      checklist: checklistOf(g),
      ready: checklistOf(g).every(c => c.ok),
      /** Ready and waiting for the signed-in person: the card calls for it. */
      canConfirm: waitsFor(g, me),
      /** My own change of the game: the vote sends it back to its creator (S10.158). */
      back: !!me && sendsBack(g, me),
      pubNote: noteOf(g, me),
      createdBy:
        g.status === 'draft' || g.status === 'review'
          ? createdByLabel(g, me)
          : undefined,
    };
  }

  protected confirm(id: string) {
    const seen = this.items().find(i => i.game?.id === id)?.game;
    this.run(id, this.service.confirm(id, seen?.version), 'Confirmed');
  }

  protected unconfirm(id: string) {
    this.run(id, this.service.unconfirm(id), 'Confirmation taken back');
  }

  protected revoke(id: string, reason: string) {
    this.run(id, this.service.revoke(id, reason), 'Publication revoked');
    this.revoking.set(null);
  }

  private run(id: string, request: Observable<unknown>, done: string) {
    this.busy.set(id);
    request.pipe(toResult()).subscribe(result => {
      this.busy.set(null);
      result.match({
        ok: () => {
          this.notify.success(done);
          this.reload();
        },
        err: error => {
          this.notify.error(error);
          // The game may have changed since the list was read (S13.6)
          this.reload();
        },
      });
    });
  }
}
