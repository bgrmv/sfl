import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  friendlyDay,
  isFriendly,
  openTodos,
  placeInSeason,
  sendsBack,
  statusAfterConfirmation,
} from '@sfl/domain';
import { scoreSides, ScoreLineComponent, type IGameDTO } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { dayText } from '@shared/lib/dates';
import { TableQuery } from '@shared/lib/table-query';
import { FeatureService, isPageOn, KIT, type MoreItem } from '@shared/ui/kit';
import { checklistOf, confirmedBy, isOnReview } from '../model/confirm-queue';
import {
  gamesOf,
  workSections,
  type GameItem,
  type WorkSection,
} from '../model/games-view';
import { waitReason } from '../model/wait-reason';
import { OpenTodosComponent, type TodoClose } from './open-todos';
import { RevokeFormComponent } from './revoke-form';

/** The weeks without a game shown at once: an old season has dozens of them. */
const MISSING_SHOWN = 3;

/** The one button of a row: a link, or the confirmation. */
interface MainAction {
  readonly label: string;
  readonly variant: 'primary' | 'ghost';
  readonly link?: (string | number)[];
  readonly query?: Record<string, string>;
}

/**
 * The games of the season with what needs work first, each with its reason and one main action;
 * the rest, Revoke too, is behind the three dots (S10.197). A table; cards on a narrow screen.
 */
@Component({
  selector: 'sfl-admin-games-list',
  imports: [
    RouterLink,
    OpenTodosComponent,
    RevokeFormComponent,
    ScoreLineComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusin)': 'moved($event)' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
      container-type: inline-size;
    }
    section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 10px;
    }
    h2 {
      margin: 0;
      font: 600 var(--sfl-fs-h2-compact) / 1.25 var(--sfl-font-head);
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }
    .count {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .who {
      display: flex;
      gap: 8px;
      margin-left: auto;
    }
    .who sfl-select {
      width: auto;
      min-width: 0;
      min-height: 36px;
    }
    .no {
      font: 600 20px / 1.1 var(--sfl-font-head);
    }
    /* The same columns in every part of the page */
    th:nth-child(1) {
      width: 76px;
    }
    th:nth-child(2) {
      width: 150px;
    }
    th:nth-child(3) {
      width: 250px;
    }
    th:nth-child(4) {
      width: 116px;
    }
    th:nth-child(6) {
      width: 168px;
    }
    .date {
      white-space: nowrap;
      color: var(--sfl-muted);
    }
    .conf {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .bars {
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .bar {
      width: 22px;
      height: 8px;
      border-radius: 2px;
      background: var(--sfl-chip);
    }
    .bar.given {
      background: var(--sfl-accent);
    }
    .of {
      padding-left: 6px;
    }
    .why {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      font-size: var(--sfl-fs-sm);
    }
    .why.done {
      color: var(--sfl-muted);
    }
    .check {
      min-height: 24px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--sfl-link);
      font: 600 var(--sfl-fs-xs) var(--sfl-font-body);
      text-decoration: underline;
      cursor: pointer;
    }
    .check:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .acts {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      gap: 6px;
    }
    tr[aria-busy='true'] {
      opacity: 0.6;
    }
    .k-table tr.more:hover td {
      background: none;
    }
    .more td {
      border-top: 0;
      padding-top: 0;
    }
    .details {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      max-width: 640px;
    }
    .details .k-list > li {
      flex-wrap: nowrap;
    }
    .none {
      margin: 0;
      padding: 14px 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      color: var(--sfl-muted);
    }
    /* A card for each game: the roles in the markup keep it a table for a screen reader */
    @container (max-width: 760px) {
      .k-scroll {
        overflow: visible;
        border: 0;
        background: none;
      }
      table,
      tbody {
        display: block;
      }
      thead {
        display: none;
      }
      .k-table tr.game {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: 10px;
        padding: var(--sfl-pad-card);
        margin-top: 10px;
        background: var(--sfl-surface);
        border: 1px solid var(--sfl-border);
        border-radius: var(--sfl-radius);
      }
      .k-table tbody tr.game:first-child {
        margin-top: 0;
      }
      .k-table tr.game.opened {
        border-bottom: 0;
        border-radius: var(--sfl-radius) var(--sfl-radius) 0 0;
      }
      .k-table tr.more {
        display: block;
        padding: 0 var(--sfl-pad-card) var(--sfl-pad-card);
        background: var(--sfl-surface);
        border: 1px solid var(--sfl-border);
        border-top: 0;
        border-radius: 0 0 var(--sfl-radius) var(--sfl-radius);
      }
      .k-table td {
        display: block;
        padding: 0;
        border: 0;
      }
      .k-table tr:hover td {
        background: none;
      }
      .wide {
        grid-column: 1 / -1;
      }
      /* The votes stand in the first line, after the date */
      .votes {
        grid-area: 1 / 3;
      }
      .score {
        grid-row: 2;
      }
      .why.done {
        display: none;
      }
      .conf {
        align-items: flex-end;
        text-align: right;
      }
      .acts {
        --sfl-target: 44px;
      }
      .acts > .main {
        flex: 1;
      }
      .who {
        width: 100%;
        margin: 0;
      }
      .who sfl-select {
        flex: 1 1 0;
        min-height: 44px;
      }
    }
  `,
  template: `
    @for (s of sections(); track s.key) {
      <section
        [attr.data-section]="s.key"
        [attr.aria-labelledby]="'games-' + s.key"
      >
        <div class="head">
          <h2 [id]="'games-' + s.key">{{ s.title }}</h2>
          <span class="count">{{ s.total }}</span>
          @if (s.key === 'published') {
            <div class="who">
              <sfl-select
                label="Captain"
                placeholder="Captain: any"
                [options]="captains()"
                [value]="captain() || null"
                (valueChange)="captain.set($event ?? '')"
              />
              <sfl-select
                label="Player"
                placeholder="Player: any"
                [options]="players()"
                [value]="player() || null"
                (valueChange)="player.set($event ?? '')"
              />
            </div>
          }
        </div>
        @if (!s.rows.length) {
          <p class="none">
            {{
              s.key === 'work'
                ? 'Nothing waits for you or for anybody else.'
                : 'No published game with them.'
            }}
          </p>
        } @else {
          <div class="k-scroll">
            <table
              class="k-table"
              role="table"
              [attr.aria-labelledby]="'games-' + s.key"
            >
              <thead role="rowgroup">
                <tr role="row">
                  <th
                    role="columnheader"
                    sflSortKey="number"
                    [query]="query"
                  >
                    Game
                  </th>
                  <th role="columnheader">Date</th>
                  <th role="columnheader">Score</th>
                  <th role="columnheader">Confirmed</th>
                  <th role="columnheader">
                    {{ s.key === 'work' ? 'What it waits for' : 'State' }}
                  </th>
                  <th role="columnheader">
                    <span class="k-visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                @for (r of s.rows; track r.key) {
                  @let open = reading() === r.key || revoking() === r.key;
                  <tr
                    role="row"
                    class="game"
                    [class.opened]="open"
                    [attr.data-row]="r.key"
                    [attr.data-number]="r.no"
                    [attr.aria-busy]="r.id && busy() === r.id ? 'true' : null"
                  >
                    <td role="cell">
                      @if (r.friendly) {
                        <sfl-badge tone="outline">Friendly</sfl-badge>
                      } @else {
                        <span class="k-visually-hidden">Game</span>
                        <span class="no">{{ r.no }}</span>
                      }
                    </td>
                    <td
                      role="cell"
                      class="date"
                    >
                      {{ r.date }}
                    </td>
                    <td
                      role="cell"
                      class="wide score"
                    >
                      @if (r.sides; as sides) {
                        <sfl-score-line [of]="sides" />
                      } @else {
                        <span class="k-muted">No game yet</span>
                      }
                    </td>
                    <td
                      role="cell"
                      class="votes"
                    >
                      @if (r.confirmed; as c) {
                        <div class="conf">
                          <span class="bars">
                            <span
                              class="bar"
                              [class.given]="c.count > 0"
                              aria-hidden="true"
                            ></span>
                            <!-- One person publishes a friendly game (S10.227) -->
                            @if (!r.friendly) {
                              <span
                                class="bar"
                                [class.given]="c.count > 1"
                                aria-hidden="true"
                              ></span>
                            }
                            <span class="of">
                              {{ c.count }} of {{ r.friendly ? 1 : 2 }}
                            </span>
                          </span>
                          @if (c.names && s.key === 'work') {
                            <span>{{ c.names }}</span>
                          }
                        </div>
                      }
                    </td>
                    <td
                      role="cell"
                      class="wide"
                    >
                      <div
                        class="why"
                        [class.done]="s.key !== 'work'"
                      >
                        <span>{{ r.reason }}</span>
                        @if (r.toCheck) {
                          <button
                            type="button"
                            class="check"
                            data-todos-toggle
                            [attr.aria-expanded]="reading() === r.key"
                            [attr.aria-controls]="
                              reading() === r.key ? 'todos-' + r.key : null
                            "
                            (click)="toggle(r.key)"
                          >
                            {{ r.toCheck }} to check
                            <span class="k-visually-hidden">
                              in {{ r.name }}
                            </span>
                          </button>
                        }
                        @if (r.revokedReason) {
                          <span class="k-hint">
                            Revoked: {{ r.revokedReason }}
                          </span>
                        }
                      </div>
                    </td>
                    <td
                      role="cell"
                      class="wide"
                    >
                      <div class="acts">
                        @if (r.main; as m) {
                          @if (m.link) {
                            <a
                              sflBtn
                              class="main"
                              data-main
                              [variant]="m.variant"
                              [routerLink]="m.link | sflPage"
                              [queryParams]="m.query"
                              [attr.aria-label]="m.label + ' ' + r.name"
                            >
                              {{ m.label }}
                            </a>
                          } @else {
                            <button
                              sflBtn
                              class="main"
                              data-main
                              type="button"
                              [disabled]="!!busy()"
                              [attr.aria-label]="m.label + ' ' + r.name"
                              (click)="act('confirm', r)"
                            >
                              {{ m.label }}
                            </button>
                          }
                        }
                        @if (r.more.length) {
                          <sfl-more-menu
                            [label]="'More actions for ' + r.name"
                            [items]="r.more"
                            (picked)="act($event, r)"
                          />
                        }
                      </div>
                    </td>
                  </tr>
                  @if (r.game && open) {
                    <tr
                      role="row"
                      class="more"
                      [id]="'todos-' + r.key"
                    >
                      <td
                        role="cell"
                        colspan="6"
                      >
                        <div class="details">
                          @if (revoking() === r.key) {
                            <sfl-revoke-form
                              [game]="r.game"
                              [busy]="!!busy()"
                              (revoked)="revoke(r, $event)"
                              (cancelled)="keep(r.key)"
                            />
                          } @else {
                            <ul
                              class="k-list"
                              aria-label="Checklist before confirming"
                            >
                              @for (c of r.checklist; track c.text) {
                                <li>
                                  <span aria-hidden="true">
                                    {{ c.ok ? '✓' : '✗' }}
                                  </span>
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
                            @if (r.asked) {
                              <sfl-open-todos
                                [game]="r.game"
                                [busy]="!!busy()"
                                (closed)="close(r, $event)"
                              />
                            }
                          }
                        </div>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
          @if (s.key === 'work' && hidden()) {
            <div>
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="button"
                (click)="everyWeek.set(true)"
              >
                {{ hidden() }} more
                {{ hidden() === 1 ? 'week' : 'weeks' }} without a game
              </button>
            </div>
          }
        }
      </section>
    }
  `,
})
export class AdminGamesListComponent {
  private readonly auth = inject(AuthService);
  private readonly features = inject(FeatureService);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly items = input.required<readonly GameItem[]>();
  readonly season = input.required<number>();
  /** Everybody by name; `nickOf` is for the search only. */
  readonly nameOf = input.required<(id: string) => string | undefined>();
  readonly nickOf = input.required<(id: string) => string | undefined>();
  /** The game that is being saved. */
  readonly busy = input<string | null>(null);
  /** The parts of the season, by the filter of the page; null shows every part. */
  readonly only = input<readonly WorkSection[] | null>(null);
  /** The filter asks for the weeks without a game: all of them are shown. */
  readonly allMissing = input(false);

  readonly confirmed = output<string>();
  readonly unconfirmed = output<string>();
  readonly revoked = output<{ id: string; reason: string }>();
  readonly todoClosed = output<{ id: string; close: TodoClose }>();

  protected readonly reading = signal<string | null>(null);
  protected readonly revoking = signal<string | null>(null);
  protected readonly everyWeek = signal(false);
  protected readonly captain = signal('');
  protected readonly player = signal('');
  protected readonly query = new TableQuery(
    [{ key: 'number', label: 'Game', type: 'number' }],
    { key: 'number', dir: 'desc' },
  );

  private readonly me = computed(() => this.auth.user()?.id);
  private readonly canEdit = computed(() => this.auth.can('games.edit'));
  private readonly canConfirm = computed(() => this.auth.can('games.confirm'));

  private readonly parts = computed(() => {
    const only = this.only();
    return workSections(this.items()).filter(
      s => !only || only.includes(s.key),
    );
  });
  /** The weeks without a game, the oldest ones: they stay behind a button. */
  private readonly folded = computed(() => {
    if (this.everyWeek() || this.allMissing()) return new Set<GameItem>();
    const missing = this.items()
      .filter(i => !i.game && !i.today)
      .sort((a, b) => b.number - a.number);
    return new Set(missing.slice(MISSING_SHOWN));
  });
  protected readonly hidden = computed(() => this.folded().size);

  protected readonly sections = computed(() => {
    const folded = this.folded();
    const who = { captain: this.captain(), player: this.player() };
    return this.parts().map(s => {
      const items = s.key === 'published' ? gamesOf(s.items, who) : s.items;
      const rows = items.filter(i => !folded.has(i)).map(i => this.row(i));
      return {
        key: s.key,
        title: s.title,
        total: items.length,
        // The game of today stays on top, whatever the order
        rows: this.query
          .apply(rows)
          .sort((a, b) => Number(b.today) - Number(a.today)),
      };
    });
  });

  // ---- who captained and who played the published games
  private readonly published = computed(
    () => this.parts().find(s => s.key === 'published')?.items ?? [],
  );
  private people(captainsOnly: boolean) {
    const nameOf = this.nameOf();
    const ids = new Set(
      this.published().flatMap(i =>
        i
          .game!.statistics.filter(s => !captainsOnly || s.isCaptain)
          .map(s => s.playerId),
      ),
    );
    return [...ids]
      .map(id => ({
        id,
        person: id,
        label: nameOf(id) ?? 'Unknown',
        also: this.nickOf()(id),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  protected readonly captains = computed(() => this.people(true));
  protected readonly players = computed(() => this.people(false));

  // ---- a row
  private row(item: GameItem) {
    const g = item.game;
    const waits = !!g && isOnReview(g);
    const asked =
      waits && this.features.isOn('FF_ADMIN_TODO') ? openTodos(g.todos) : 0;
    const checklist = waits ? checklistOf(g) : [];
    // The last line of the checklist is the open items: they are counted one by one
    const required = checklist.slice(0, -1).filter(c => !c.ok).length;
    const main = this.mainOf(item);
    return {
      key: g?.id ?? `missing-${item.number}`,
      id: g?.id,
      game: g,
      // To sort by; the row is named by `no`
      number: placeInSeason(item.number),
      no: item.number,
      friendly: !!friendlyDay(item.number),
      name: friendlyDay(item.number)
        ? `the friendly game of ${dayText(item.iso)}`
        : `game ${item.number}`,
      today: !!item.today,
      date: dayText(g?.playedAt ?? item.iso),
      sides: g ? this.sidesOf(g) : null,
      confirmed: g && g.status !== 'skipped' ? this.votesOf(g) : null,
      reason: g
        ? waitReason(g, { me: this.me(), canConfirm: this.canConfirm() })
        : item.today
          ? 'Today: the game is not started'
          : 'No game saved',
      revokedReason: g?.status === 'draft' ? g.revoked?.reason : undefined,
      asked,
      checklist,
      toCheck: required + asked,
      main,
      more: g ? this.moreOf(item, g, main) : [],
    };
  }

  private sidesOf(g: IGameDTO) {
    const sides = scoreSides(g, this.nameOf());
    return g.statistics.length ? sides : { ...sides, score: '– : –' };
  }

  private votesOf(g: IGameDTO) {
    const votes = g.confirmations ?? [];
    return {
      count: votes.length,
      names: votes
        .map(c => (c.accountId === this.me() ? 'you' : (c.name ?? 'someone')))
        .join(', '),
    };
  }

  private pageOf(g: IGameDTO) {
    const link = ['/games/details', g.season, g.number];
    return isPageOn(this.features, link) ? link : null;
  }

  /** The wizard: to edit, or to check a game that is not published yet (S10.157). */
  private wizardOf(g: IGameDTO) {
    if (!this.canEdit() && !(this.canConfirm() && isOnReview(g))) return null;
    return ['/admin/wizard', g.season, g.number];
  }

  private mainOf({ game: g, iso, mark }: GameItem): MainAction | null {
    if (!g)
      return this.canEdit()
        ? {
            label: 'Fill in',
            variant: 'primary',
            link: ['/admin/wizard'],
            query: { date: iso },
          }
        : null;
    const page = this.pageOf(g);
    const wizard = this.wizardOf(g);
    const edit = this.canEdit() ? 'Edit' : 'Check';
    if (g.status === 'published' && page)
      return { label: 'Open', variant: 'ghost', link: page };
    if (mark === 'confirm' && this.canConfirm())
      return { label: this.voteOf(g), variant: 'primary' };
    if (mark === 'new' && wizard)
      return {
        label: !this.canEdit()
          ? 'Check'
          : g.statistics.length
            ? 'Finish'
            : 'Fill in',
        variant: this.canEdit() ? 'primary' : 'ghost',
        link: wizard,
      };
    if (g.status !== 'skipped' && page)
      return { label: 'Review', variant: 'ghost', link: page };
    return wizard ? { label: edit, variant: 'ghost', link: wizard } : null;
  }

  private voteOf(g: IGameDTO) {
    const me = this.me()!;
    if (sendsBack(g, me)) return 'Send back';
    if (isFriendly(g)) return 'Publish';
    return statusAfterConfirmation(g, me) === 'published'
      ? 'Confirm'
      : 'Send to review';
  }

  /** What the main button does not do; the dangerous one is the last. */
  private moreOf(
    { mark }: GameItem,
    g: IGameDTO,
    main: MainAction | null,
  ): MoreItem[] {
    const page = g.status === 'skipped' ? null : this.pageOf(g);
    const wizard = this.wizardOf(g);
    const links: (MoreItem | null)[] = [
      page && { key: 'review', label: 'Review', link: page },
      wizard && {
        key: 'edit',
        // The confirmed part of a published game waits for a revoke (S10.226)
        label: !this.canEdit()
          ? 'Check'
          : g.status === 'published' && !isFriendly(g)
            ? 'Add photos or text'
            : 'Edit',
        link: wizard,
      },
    ];
    const taken = main?.link?.join('/');
    return [
      ...links.filter(
        (i): i is MoreItem =>
          !!i && (i.link as (string | number)[]).join('/') !== taken,
      ),
      ...(mark !== 'played' && confirmedBy(g, this.me())
        ? [{ key: 'unconfirm', label: 'Take my confirmation back' }]
        : []),
      ...(g.status === 'published' && this.canConfirm()
        ? [{ key: 'revoke', label: 'Revoke publication', danger: true }]
        : []),
    ];
  }

  // ---- the actions
  protected toggle(key: string) {
    this.revoking.set(null);
    this.reading.set(this.reading() === key ? null : key);
  }

  protected act(key: string, row: { key: string; id?: string }) {
    if (!row.id) return;
    this.reading.set(null);
    this.revoking.set(key === 'revoke' ? row.key : null);
    if (key === 'revoke') return;
    this.returnTo = row.key;
    if (key === 'confirm') this.confirmed.emit(row.id);
    if (key === 'unconfirm') this.unconfirmed.emit(row.id);
  }

  protected revoke(row: { key: string; id?: string }, reason: string) {
    this.returnTo = row.key;
    this.revoked.emit({ id: row.id!, reason });
    this.revoking.set(null);
  }

  protected close(row: { key: string; id?: string }, close: TodoClose) {
    this.returnTo = row.key;
    this.todoClosed.emit({ id: row.id!, close });
  }

  /** The person changed his mind: back to the three dots he came from. */
  protected keep(key: string) {
    this.revoking.set(null);
    this.focusRow(key);
  }

  // ---- the focus: the button of an action is gone once the row has changed or moved
  private returnTo: string | null = null;

  protected moved(event: Event) {
    const row = (event.target as Element).closest('[data-row]');
    if (row?.getAttribute('data-row') !== this.returnTo) this.returnTo = null;
  }

  private focusRow(key: string) {
    this.host
      .querySelector<HTMLElement>(`[data-row="${key}"] [data-more]`)
      ?.focus({ preventScroll: true });
  }

  constructor() {
    afterRenderEffect(() => {
      this.sections();
      if (this.busy() || !this.returnTo) return;
      const at = document.activeElement;
      if (!at || at === document.body) this.focusRow(this.returnTo);
    });
  }
}
