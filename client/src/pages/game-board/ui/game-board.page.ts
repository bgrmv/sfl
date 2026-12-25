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
import { catchError, of, switchMap } from 'rxjs';
import { GameService, GamesStore } from '@entities/game';
import { gameView } from '../model/game-view';
import { GameCommentsComponent } from '@entities/comment';
import {
  type MediaNames,
  MediaService,
  PhotoGridComponent,
} from '@entities/media';
import {
  PlayerChipComponent,
  PlayersService,
  PlayersStore,
} from '@entities/player';
import { TagChipsComponent, TagsService } from '@entities/tag';
import { AuthService } from '@shared/auth/auth.service';
import { LINEUP } from '@shared/dummy';
import { seasonLabel } from '@shared/lib/season-label';
import { FeatureService, KIT } from '@shared/ui/kit';

/**
 * Game page of the design. LIVE: the score, captains, MVP, scorers, squads and the story
 * (GamesStore + PlayersStore), the goals in order when the game has them. DUMMY: the line-up map
 * (`FF_GAME_MAP`); the photos and the comments are LIVE (MediaService, CommentsService).
 */
@Component({
  selector: 'sfl-game-board-page',
  imports: [
    GameCommentsComponent,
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
    .halves {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: var(--sfl-gap);
    }
    .half-title {
      display: flex;
      justify-content: space-between;
      font-size: var(--sfl-fs-sm);
      margin: 0 0 6px;
    }
    .team-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex: none;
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
        <a routerLink="/games">Games</a>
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
      } @else if (!view()) {
        <sfl-state
          title="Game not found"
          [text]="
            unpublished()
              ? 'This game is not published yet: it appears here once two people confirm it.'
              : 'This Saturday has no game yet.'
          "
        >
          <a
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

        <div class="k-grid">
          <sfl-section
            *sflFeature="'FF_GAME_MVP'"
            flag="FF_GAME_MVP"
            [title]="'MVP · ' + v.mvp.length"
          >
            <ul class="k-list">
              @for (m of v.mvp; track m.id) {
                <li [attr.data-medal]="m.place">
                  @if (m.place) {
                    <sfl-icon
                      [class]="'medal medal-' + m.place"
                      [name]="'medal-' + m.place"
                      [size]="28"
                      [title]="m.medal + ' MVP'"
                    />
                    <span class="k-visually-hidden">{{ m.medal }} MVP</span>
                  }
                  <sfl-player-chip
                    class="k-grow"
                    [playerId]="m.id"
                    [name]="m.name"
                    [size]="40"
                    [bold]="true"
                  />
                </li>
              } @empty {
                <li class="k-muted">No MVP in this game.</li>
              }
            </ul>
            <p class="k-hint">
              Named by the organiser, and optional. From the season S26/27 an
              MVP gets a medal: gold, silver or bronze.
            </p>
          </sfl-section>

          <sfl-section
            *sflFeature="'FF_GAME_EVENTS'"
            flag="FF_GAME_EVENTS"
            title="Goals"
          >
            @if (v.halves && v.timeline.length) {
              <div
                class="halves"
                data-halves
              >
                @for (h of v.halves; track h.title) {
                  <section [attr.aria-label]="h.title">
                    <h3 class="half-title">
                      {{ h.title }}
                      <b class="k-num">{{ h.a }} : {{ h.b }}</b>
                    </h3>
                    <ol
                      class="k-list"
                      [attr.aria-label]="'Goals of the ' + h.title"
                    >
                      @for (e of h.goals; track e.n) {
                        <li>
                          <b class="k-num">{{ e.score }}</b>
                          <span
                            class="team-dot"
                            [style.background]="e.color"
                            aria-hidden="true"
                          ></span>
                          <span class="k-grow">
                            {{ e.text }}
                            <span class="k-visually-hidden">
                              · {{ e.team }}
                            </span>
                            @if (e.assisters) {
                              <span class="k-muted">· {{ e.assisters }}</span>
                            }
                          </span>
                          @for (m of e.moments; track m) {
                            <sfl-badge tone="accent">{{ m }}</sfl-badge>
                          }
                        </li>
                      } @empty {
                        <li class="k-muted">No goals in this half.</li>
                      }
                    </ol>
                  </section>
                }
              </div>
              <p class="k-hint">
                Header ×2 · Penalty +1 · Assist +1 for the assister, +2 before a
                header · Own goal counts for the opponent, −1 for the author.
              </p>
            } @else if (v.timeline.length) {
              <ol
                class="k-list"
                aria-label="Goals in the order they were scored"
              >
                @for (e of v.timeline; track e.n) {
                  <li>
                    <b class="k-num">{{ e.score }}</b>
                    <sfl-badge>{{ e.team }}</sfl-badge>
                    <span class="k-grow">
                      {{ e.text }}
                      @if (e.assisters) {
                        <span class="k-muted">· {{ e.assisters }}</span>
                      }
                    </span>
                    @for (m of e.moments; track m) {
                      <sfl-badge tone="accent">{{ m }}</sfl-badge>
                    }
                  </li>
                }
              </ol>
              <p class="k-hint">
                Header ×2 · Penalty +1 · Assist +1 for the assister, +2 before a
                header · Own goal counts for the opponent, −1 for the author.
              </p>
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
              <p class="k-hint">
                The order of goals is not recorded for this game. Header ×2 ·
                Penalty +1 · Assist +1 for the assister · Own goal counts for
                the opponent, −1 for the author.
              </p>
            }
          </sfl-section>
        </div>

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
                          <a [routerLink]="['/players', p.id]">{{ p.name }}</a>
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
            <p
              class="k-prose"
              style="white-space: pre-line"
            >
              {{ v.story }}
            </p>
            @if (v.storyAuthor) {
              <p
                class="k-hint"
                data-story-author
              >
                — {{ v.storyAuthor }}
                @if (v.storyAuthorFan) {
                  <sfl-fan-mark [size]="14" />
                }
              </p>
            }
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
                    <a [routerLink]="['/players', f.playerId]">{{ f.name }}</a>
                  } @else {
                    {{ f.name }}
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
              *sflFeature="'FF_PAGE_MEDIA'"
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
              [routerLink]="['/games/details', season(), Number(number()) - 1]"
            >
              ← Game {{ Number(number()) - 1 }}
            </a>
          } @else {
            <span></span>
          }
          <a
            class="k-link"
            [routerLink]="['/games/details', season(), Number(number()) + 1]"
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
    toObservable(this.gameId).pipe(
      switchMap(gameId =>
        gameId ? this.mediaService.find({ gameId, sort: 'old' }) : of([]),
      ),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  /** The tags of the league, read once; without them the page simply has no tags. */
  private readonly allTags = toSignal(
    inject(FeatureService).isOn('FF_PAGE_TAGS')
      ? inject(TagsService)
          .list()
          .pipe(catchError(() => of([])))
      : of([]),
    { initialValue: [] },
  );
  protected readonly tags = computed(() => {
    const ids = new Set(this.game()?.tagIds ?? []);
    return this.allTags().filter(tag => ids.has(tag.id));
  });

  /** The game of the address; outside the admin area only a published one (S10.102). */
  private readonly game = computed(() =>
    this.games
      .gamesEntities()
      .find(g => g.number === Number(this.number()) && g.status !== 'furture'),
  );
  protected readonly unpublished = computed(
    () => !!this.game() && this.game()!.status !== 'published',
  );
  protected readonly people = computed<MediaNames>(
    () =>
      new Map(
        this.players
          .playersEntities()
          .map(p => [p.id, { label: p.nickname, link: ['/players', p.id] }]),
      ),
  );
  protected readonly view = computed(() => {
    const game = this.game();
    if (!game || game.status !== 'published') {
      return null;
    }
    const names = new Map(
      this.players.playersEntities().map(p => [p.id, p.nickname]),
    );
    return gameView(game, names);
  });
}
