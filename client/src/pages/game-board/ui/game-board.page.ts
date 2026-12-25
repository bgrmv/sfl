import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { startOfDay } from 'date-fns';
import { catchError, of, startWith, switchMap } from 'rxjs';
import {
  CaptainsDuelComponent,
  GameForecastComponent,
  GameService,
  GamesStore,
  GameStageComponent,
  type GameStage,
  type IGameDTO,
} from '@entities/game';
import { duelView, gameView } from '../model/game-view';
import { GameStoryComponent } from './game-story';
import { GameCommentsComponent } from '@entities/comment';
import {
  type MediaNames,
  MediaService,
  PhotoGridComponent,
} from '@entities/media';
import {
  isDeceased,
  PlayerChipComponent,
  PlayersService,
  PlayersStore,
} from '@entities/player';
import { TagChipsComponent, TagsService } from '@entities/tag';
import { AuthService } from '@shared/auth/auth.service';
import { LINEUP } from '@shared/dummy';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { seasonLabel } from '@shared/lib/season-label';
import { FeatureService, KIT } from '@shared/ui/kit';

/**
 * Game page of the design. LIVE: the score, the goals in order with the course of the score and
 * the kinds, the forecast, MVP, the duel of the captains, squads and the story (GamesStore +
 * PlayersStore, `GET /games/duel`); a game ahead shows its captains only. DUMMY: the line-up map
 * (`FF_GAME_MAP`); the photos and the comments are LIVE (MediaService, CommentsService).
 */
@Component({
  selector: 'sfl-game-board-page',
  imports: [
    CaptainsDuelComponent,
    GameCommentsComponent,
    GameForecastComponent,
    GameStageComponent,
    GameStoryComponent,
    PhotoGridComponent,
    PlayerChipComponent,
    RouterLink,
    TagChipsComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fans {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .medal-1 {
      color: var(--sfl-gold);
    }
    .medal-2 {
      color: var(--sfl-silver);
    }
    .medal-3 {
      color: var(--sfl-bronze);
    }
    .halves-score {
      gap: var(--sfl-gap);
      justify-content: center;
      margin: 0;
    }
    .halves-score > span {
      display: inline-flex;
      gap: 6px;
      align-items: baseline;
    }
    .charts {
      gap: var(--sfl-gap-xl);
    }
    /* Both charts are off */
    .charts:empty {
      display: none;
    }
    .mvps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .mvps > li:not(.none) {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px 8px 8px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .unpublished {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sfl-gap);
      margin: 0;
    }
    .squad {
      border-top: 4px solid var(--sfl-border);
      padding-top: 6px;
    }
  `,
  providers: [
    GameService,
    GamesStore,
    PlayersService,
    PlayersStore,
    MediaService,
  ],
  template: `
    <div class="k-page k-page--loose">
      <nav
        class="k-small k-muted"
        aria-label="Breadcrumb"
      >
        <a [routerLink]="'/games' | sflPage">Games</a>
        / {{ seasonName() }} / Game
        {{ number() }}
      </nav>

      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (failed()) {
        <sfl-state
          kind="error"
          title="The game did not load"
          text="The server did not answer. Try again in a minute."
        >
          <button
            sflBtn
            type="button"
            (click)="load()"
          >
            Try again
          </button>
        </sfl-state>
      } @else if (upcoming(); as d) {
        <!-- A game ahead with its captains named: the announcement (S10.149) -->
        <sfl-page-head
          [title]="'Game ' + number()"
          [lead]="d.date + ' · Season ' + seasonName()"
        >
          @if (unpublished() && canEdit()) {
            <a
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              Open in the wizard
            </a>
          }
        </sfl-page-head>
        <p data-upcoming>
          Not played yet: {{ d.a.name }} and {{ d.b.name }} are the captains.
        </p>
        @if (d.expected; as expected) {
          <sfl-section
            *sflFeature="'FF_GAME_FORECAST'"
            flag="FF_GAME_FORECAST"
            title="Forecast"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-game-forecast
              [expected]="expected"
              [aName]="'Team ' + d.a.name"
              [bName]="'Team ' + d.b.name"
              [aColor]="d.a.color"
              [bColor]="d.b.color"
            />
          </sfl-section>
        }
        <sfl-section
          *sflFeature="'FF_GAME_DUEL'"
          flag="FF_GAME_DUEL"
          title="Captains duel"
        >
          <sfl-system-switch [season]="season()" />
          <sfl-captains-duel
            [duel]="d.duel"
            [aName]="d.a.name"
            [bName]="d.b.name"
            [aColor]="d.a.color"
            [bColor]="d.b.color"
          />
        </sfl-section>
      } @else if (duelPending() && !view()?.published) {
        <sfl-state kind="loading" />
      } @else if (!view()) {
        <sfl-state
          [title]="missing().title"
          [text]="missing().text"
        >
          <a
            *sflPage="'/games'"
            sflBtn
            routerLink="/games"
          >
            All games
          </a>
          @if (unpublished() && canEdit()) {
            <a
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              Open in the wizard
            </a>
          }
        </sfl-state>
      } @else {
        @let v = view()!;
        <sfl-page-head
          [title]="'Game ' + number()"
          [lead]="v.date + ' · Season ' + seasonName()"
        >
          @if (canEdit()) {
            <a
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              Edit
            </a>
          }
        </sfl-page-head>
        @if (stage(); as s) {
          <!-- Only those who confirm games get it from the server (S10.164) -->
          <p
            class="unpublished"
            data-unpublished
          >
            <sfl-game-stage [stage]="s" />
            <span class="k-small k-muted">
              Not published: it does not count in the ratings. Visitors do not
              see this game.
            </span>
          </p>
        }

        <sfl-scoreboard
          *sflFeature="'FF_GAME_SCOREBOARD'"
          [aName]="v.a.name"
          [bName]="v.b.name"
          [a]="v.a.score"
          [b]="v.b.score"
          [aSub]="'1st draft · captain ' + v.a.captain"
          [bSub]="'2nd draft · captain ' + v.b.captain"
        />
        @if (v.halves) {
          <!-- The score of each half from the goal order and the half-time (S10.104) -->
          <p
            *sflFeature="'FF_GAME_SCOREBOARD'"
            class="k-row halves-score"
            data-halves-score
          >
            @for (h of v.halves; track h.title) {
              <span>
                <span class="k-muted">{{ h.title }}</span>
                <b class="k-num">{{ h.a }} : {{ h.b }}</b>
              </span>
            }
          </p>
        }

        <!-- The order of the sections: S10.150, S10.149 -->
        @if (v.forecast; as f) {
          <sfl-section
            *sflFeature="'FF_GAME_FORECAST'"
            flag="FF_GAME_FORECAST"
            title="Forecast and reality"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-game-forecast
              [expected]="f.expected"
              [real]="f.real"
              [aName]="v.a.name"
              [bName]="v.b.name"
              [aColor]="v.a.color"
              [bColor]="v.b.color"
            />
          </sfl-section>
        }
        <sfl-section
          *sflFeature="'FF_GAME_EVENTS'"
          flag="FF_GAME_EVENTS"
          title="Goals"
        >
          @if (v.timeline.length) {
            <sfl-goal-feed
              [goals]="v.timeline"
              [halves]="v.halves"
            />
          } @else {
            <ul class="k-list">
              @for (s of v.scorers; track s.id) {
                <li>
                  <sfl-badge>{{ s.team }}</sfl-badge>
                  <span class="k-grow">{{ s.name }}</span>
                  <span class="k-small k-muted">{{ s.text }}</span>
                </li>
              } @empty {
                <li class="k-muted">No goals recorded.</li>
              }
            </ul>
            @if (v.scorers.length) {
              <p class="k-hint">
                The order of goals is not recorded for this game.
              </p>
            }
          }
          @if (v.scorers.length) {
            <sfl-goal-legend [items]="v.legend" />
          }
        </sfl-section>

        @if (v.goalKinds.length) {
          <div class="k-grid charts">
            @if (v.timeline.length) {
              <sfl-section
                *sflFeature="'FF_GAME_GOAL_CHART'"
                flag="FF_GAME_GOAL_CHART"
                title="Course of the score"
              >
                <sfl-score-steps
                  [steps]="v.steps"
                  [breakAfter]="v.halfTimeAfter"
                  [aName]="v.a.name"
                  [bName]="v.b.name"
                  [aColor]="v.a.color"
                  [bColor]="v.b.color"
                />
              </sfl-section>
            }
            <sfl-section
              *sflFeature="'FF_GAME_GOAL_KINDS'"
              flag="FF_GAME_GOAL_KINDS"
              title="Goals by kind"
            >
              <sfl-paired-bars
                label="Goals by kind"
                [rows]="v.goalKinds"
                [aName]="v.a.name"
                [bName]="v.b.name"
                [aColor]="v.a.color"
                [bColor]="v.b.color"
              />
            </sfl-section>
          </div>
        }

        <sfl-section
          *sflFeature="'FF_GAME_MVP'"
          flag="FF_GAME_MVP"
          [title]="'MVP · ' + v.mvp.length"
        >
          <ul
            class="mvps"
            data-mvp
          >
            @for (m of v.mvp; track m.id) {
              <li [attr.data-medal]="m.place">
                @if (m.place) {
                  <sfl-icon
                    [class]="'medal medal-' + m.place"
                    [name]="'medal-' + m.place"
                    [size]="28"
                    [title]="m.medal + ' MVP'"
                  />
                }
                <sfl-player-chip
                  [playerId]="m.id"
                  [name]="m.name"
                  [deceased]="m.deceased"
                  [size]="40"
                  [bold]="true"
                >
                  {{ m.medal }} MVP
                </sfl-player-chip>
                @if (m.reason) {
                  <sfl-info-tip [label]="'Why ' + m.name">
                    {{ m.reason }}
                  </sfl-info-tip>
                }
              </li>
            } @empty {
              <li class="k-muted none">No MVP in this game.</li>
            }
          </ul>
          <p class="k-hint">
            Named by the organiser, and optional. From the season S26/27 an MVP
            gets a medal: gold, silver or bronze.
          </p>
        </sfl-section>

        @if (duel(); as d) {
          <sfl-section
            *sflFeature="'FF_GAME_DUEL'"
            flag="FF_GAME_DUEL"
            title="Captains duel"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-captains-duel
              [duel]="d.duel"
              [aName]="d.a.name"
              [bName]="d.b.name"
              [aColor]="d.a.color"
              [bColor]="d.b.color"
            />
          </sfl-section>
        }

        <sfl-section
          *sflFeature="'FF_GAME_MAP'"
          flag="FF_GAME_MAP"
          title="Line-up map"
        >
          <!-- DUMMY (FF_GAME_MAP): positions on the pitch (x, y) are not stored (S10.38) -->
          <sfl-pitch [players]="lineup" />
          <p class="k-hint">
            The beach pitch in Jūrmala: the sea is on the north side, the dunes
            on the south side.
          </p>
        </sfl-section>

        <sfl-section
          *sflFeature="'FF_GAME_SQUADS'"
          flag="FF_GAME_SQUADS"
          title="Draft and squads"
        >
          <div class="k-grid">
            @for (s of v.squads; track s.title) {
              <div
                class="k-scroll squad"
                [style.border-top-color]="s.color"
                data-squad
              >
                <h3>{{ s.title }}</h3>
                <table class="k-table">
                  <caption class="k-visually-hidden">
                    Squad {{ s.title }}
                  </caption>
                  <thead>
                    <tr>
                      <th
                        *sflFeature="'FF_GAME_PICK_ORDER'"
                        class="r"
                      >
                        <abbr title="Number of the pick in the draft">#</abbr>
                      </th>
                      <th>Player</th>
                      @if (v.positions) {
                        <th>Pos</th>
                      }
                      <th class="r">
                        G+A
                        <sfl-metric-hint metric="goals" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of s.players; track p.id) {
                      <tr>
                        <td
                          *sflFeature="'FF_GAME_PICK_ORDER'"
                          class="r k-muted"
                          data-pick
                        >
                          {{ p.captain ? '' : p.pick }}
                        </td>
                        <td>
                          <a [routerLink]="['/players', p.id] | sflPage">
                            {{ p.name }}
                          </a>
                          @if (p.deceased) {
                            <sfl-memorial-ribbon />
                          }
                          @if (p.captain) {
                            <sfl-badge tone="accent">C</sfl-badge>
                          }
                          @if (p.medalPlace) {
                            <sfl-icon
                              [class]="'medal-' + p.medalPlace"
                              [name]="'medal-' + p.medalPlace"
                              [size]="18"
                              [title]="p.medal + ' MVP'"
                            />
                            <span class="k-visually-hidden">
                              {{ p.medal }} MVP
                            </span>
                          }
                          @if (p.transfer) {
                            <sfl-badge data-transfer>
                              {{ p.transfer }}
                            </sfl-badge>
                          }
                          @if (p.injured) {
                            <sfl-badge
                              tone="outline"
                              data-injured
                            >
                              ✚ {{ p.injured }}
                            </sfl-badge>
                          }
                        </td>
                        @if (v.positions) {
                          <td>
                            <sfl-position-badge
                              [role]="p.pos"
                              [detail]="p.posDetail"
                              empty="–"
                            />
                            @if (p.halves) {
                              <span class="k-small k-muted">
                                {{ p.halves }}
                              </span>
                            }
                          </td>
                        }
                        <td class="r">{{ p.goals }}+{{ p.assists }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </sfl-section>

        @if (v.story) {
          <sfl-section
            *sflFeature="'FF_GAME_STORY'"
            flag="FF_GAME_STORY"
            title="Story of the game"
          >
            <sfl-game-story
              [text]="v.story"
              [author]="v.storyAuthor"
              [authorFan]="v.storyAuthorFan"
              [authorDeceased]="!!v.storyAuthorDeceased"
            />
          </sfl-section>
        }

        @if (tags().length) {
          <sfl-section title="Tags">
            <sfl-tag-chips [tags]="tags()" />
          </sfl-section>
        }

        @if (v.fans.length) {
          <sfl-section
            *sflFeature="'FF_GAME_FANS'"
            flag="FF_GAME_FANS"
            [title]="'Fans · ' + v.fans.length"
          >
            <ul
              class="fans"
              data-fans
            >
              @for (f of v.fans; track f.key) {
                <li>
                  <sfl-fan-mark />
                  @if (f.playerId) {
                    <a [routerLink]="['/players', f.playerId] | sflPage">
                      {{ f.name }}
                    </a>
                  } @else {
                    {{ f.name }}
                  }
                  @if (f.deceased) {
                    <sfl-memorial-ribbon />
                  }
                </li>
              }
            </ul>
          </sfl-section>
        }

        @if (photos().length) {
          <sfl-section
            *sflFeature="'FF_GAME_MEDIA'"
            flag="FF_GAME_MEDIA"
            title="Photo and video"
          >
            <sfl-photo-grid
              [photos]="photos().slice(0, 12)"
              [people]="people()"
            />
            <a
              *sflPage="'/media'"
              class="k-link"
              routerLink="/media"
              [queryParams]="{ season: photos()[0].season, game: gameId() }"
            >
              All photos of the game
            </a>
          </sfl-section>
        }

        @if (v.published) {
          <sfl-section
            *sflFeature="'FF_GAME_COMMENTS'"
            flag="FF_GAME_COMMENTS"
            title="Comments"
          >
            @if (gameId(); as id) {
              <sfl-game-comments [gameId]="id" />
            }
          </sfl-section>
        }
      }

      @if (validAddress()) {
        <div class="k-row k-between">
          @if (Number(number()) > 1) {
            <a
              class="k-link"
              [routerLink]="
                ['/games/details', season(), Number(number()) - 1] | sflPage
              "
            >
              ← Game {{ Number(number()) - 1 }}
            </a>
          } @else {
            <span></span>
          }
          <a
            class="k-link"
            [routerLink]="
              ['/games/details', season(), Number(number()) + 1] | sflPage
            "
          >
            Game {{ Number(number()) + 1 }} →
          </a>
        </div>
      }
    </div>
  `,
})
export class GameBoardPageComponent {
  private readonly games = inject(GamesStore);
  private readonly players = inject(PlayersStore);
  /** The wizard is for an editor or the admin (ADR 0030). */
  private readonly auth = inject(AuthService);
  private readonly system = inject(RatingSystemStore).system;
  readonly canEdit = computed(() => this.auth.can('games.edit'));
  readonly season = input('');
  /** "S26/27"; a broken address is shown as it is. */
  protected readonly seasonName = computed(() =>
    Number(this.season()) > 0 ? seasonLabel(this.season()) : this.season(),
  );
  readonly number = input('');
  protected readonly Number = Number;
  protected readonly lineup = LINEUP;
  protected readonly loading = computed(
    () => this.games.loading() || this.players.loading(),
  );

  protected readonly failed = computed(() => !!this.games.error());
  /** `/games/details/abc/1` is a wrong link: there is no next or previous game to offer. */
  protected readonly validAddress = computed(
    () => Number(this.season()) > 0 && Number(this.number()) > 0,
  );

  constructor() {
    effect(() => this.load());
  }

  protected load() {
    const season = Number(this.season());
    if (season) {
      this.games.initGamesStore({ season });
    }
  }

  private readonly mediaService = inject(MediaService);
  protected readonly gameId = computed(
    () =>
      this.games
        .gamesEntities()
        .find(g => g.number === Number(this.number()) && g.status !== 'furture')
        ?.id,
  );
  /** The photos of the game; loaded again when another game is opened. */
  protected readonly photos = toSignal(
    toObservable(
      computed(() =>
        this.features.isOn('FF_GAME_MEDIA') ? this.gameId() : undefined,
      ),
    ).pipe(
      switchMap(gameId =>
        gameId ? this.mediaService.find({ gameId, sort: 'old' }) : of([]),
      ),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  private readonly tagsService = inject(TagsService);
  /** The tags of the league, read once; without them the page simply has no tags. */
  private readonly allTags = toSignal(
    toObservable(computed(() => this.features.isOn('FF_PAGE_TAGS'))).pipe(
      switchMap(on =>
        on ? this.tagsService.list().pipe(catchError(() => of([]))) : of([]),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly tags = computed(() => {
    const ids = new Set(this.game()?.tagIds ?? []);
    return this.allTags().filter(tag => ids.has(tag.id));
  });

  /**
   * The game of the address. The server gives one that is not published only to those who confirm
   * games, a visitor has the placeholder of the Saturday instead (S10.164).
   */
  private readonly game = computed(() =>
    this.games
      .gamesEntities()
      .find(g => g.number === Number(this.number()) && g.status !== 'furture'),
  );
  protected readonly unpublished = computed(
    () => !!this.game() && this.game()!.status !== 'published',
  );
  /** The mark of a game that is not published; `null` for a published one and a skipped week. */
  protected readonly stage = computed<GameStage | null>(() => {
    const status = this.game()?.status;
    if (status === 'review') return 'review';
    return status === 'draft' || status === 'new' ? 'draft' : null;
  });
  /** Why there is nothing to show at this address. */
  protected readonly missing = computed(() => {
    if (this.stage()) {
      return {
        title: 'Empty game',
        text: 'Nothing is filled in yet. Visitors do not see this game.',
      };
    }
    return this.unpublished()
      ? {
          title: 'No game this week',
          text: 'No game was played this Saturday.',
        }
      : {
          title: 'Game not found',
          text: 'This Saturday has no game yet.',
        };
  });
  protected readonly people = computed<MediaNames>(
    () =>
      new Map(
        this.players
          .playersEntities()
          .map(p => [p.id, { label: p.nickname, link: ['/players', p.id] }]),
      ),
  );
  private readonly names = computed(
    () => new Map(this.players.playersEntities().map(p => [p.id, p.nickname])),
  );
  private readonly deceased = computed(
    () =>
      new Set(
        this.players
          .playersEntities()
          .filter(isDeceased)
          .map(p => p.id),
      ),
  );
  protected readonly view = computed(() => {
    const game = this.game();
    if (!game) return null;
    if (game.status !== 'published' && !(this.stage() && filled(game))) {
      return null;
    }
    return gameView(game, this.names(), this.system(), this.deceased());
  });

  private readonly gameService = inject(GameService);
  private readonly features = inject(FeatureService);
  private readonly duelOn = computed(() => this.features.isOn('FF_GAME_DUEL'));
  /** The address to ask the duel of: a published game or a Saturday that has not passed. */
  private readonly duelOf = computed(() => {
    if (!this.duelOn() || this.loading() || this.failed()) return '';
    const day = this.games
      .gamesEntities()
      .find(g => g.number === Number(this.number()));
    const ahead =
      !!day &&
      day.status !== 'skipped' &&
      startOfDay(day.playedAt) >= startOfDay(new Date());
    return this.view()?.published || ahead
      ? `${this.season()}/${this.number()}`
      : '';
  });
  /** `undefined` while it is asked; `null`: nothing to show, the page lives without it. */
  private readonly duelAnswer = toSignal(
    toObservable(this.duelOf).pipe(
      switchMap(address => {
        if (!address) return of(null);
        const [season, number] = address.split('/').map(Number);
        return this.gameService.duel(season, number).pipe(
          catchError(() => of(null)),
          startWith(undefined),
        );
      }),
    ),
    { initialValue: null },
  );
  protected readonly duelPending = computed(
    () => this.duelAnswer() === undefined,
  );
  protected readonly duel = computed(() => {
    const answer = this.duelAnswer();
    return answer ? duelView(answer, this.names(), this.system()) : null;
  });
  /** The announcement; a game with goals is already played, even on its own day. */
  protected readonly upcoming = computed(() => {
    const game = this.game();
    const played = game?.status === 'published' || (!!game && hasGoals(game));
    return played || !this.duel()?.upcoming ? null : this.duel();
  });
}

const filled = (game: IGameDTO) => game.statistics.length > 0;

const hasGoals = (game: IGameDTO) =>
  game.statistics.some(
    s => s.goalsByFoot + s.goalsByHead + s.goalsByPenalty + s.goalsByOwn > 0,
  );
