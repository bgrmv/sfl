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
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import {
  CaptainsDuelComponent,
  GameForecastComponent,
  GameLookComponent,
  GameLookLabelComponent,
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
  GameAlbumComponent,
  type MediaNames,
  MediaService,
} from '@entities/media';
import {
  isDeceased,
  PlayersService,
  PlayersStore,
  playerLinks,
} from '@entities/player';
import { TagChipsComponent, TagsService } from '@entities/tag';
import { AuthService } from '@shared/auth/auth.service';
import { LINEUP } from '@shared/dummy';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { seasonLabel } from '@shared/lib/season-label';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { friendlyDay } from '@sfl/domain';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { fanGamesText, FeatureService, KIT } from '@shared/ui/kit';
import { GAME_PAGE_TEXTS } from '../i18n';

/**
 * Game page of the design. LIVE: the score with MVP and the facts, the goals in order with the course
 * of the score and the kinds, the forecast, the duel of the captains, squads and the story (GamesStore +
 * PlayersStore, `GET /games/duel`); a game ahead shows its captains only. DUMMY: the line-up map
 * (`FF_PUBLIC_GAME_MAP`); the photos and the comments are LIVE (MediaService, CommentsService).
 */
@Component({
  selector: 'sfl-game-board-page',
  imports: [
    CaptainsDuelComponent,
    GameAlbumComponent,
    GameCommentsComponent,
    GameForecastComponent,
    GameLookComponent,
    GameLookLabelComponent,
    GameStageComponent,
    GameStoryComponent,
    RouterLink,
    TagChipsComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .waits sfl-scoreboard ~ * {
      visibility: hidden;
    }
    /* Over the board of the score, under its words */
    .look {
      position: absolute;
      inset: 0;
      z-index: -1;
      border-radius: inherit;
    }
    /* On a phone the names of the teams stand near the edge */
    @media (max-width: 640px) {
      .look {
        --look-edge: 44px;
      }
    }
    .look-label {
      display: flex;
      justify-content: center;
      margin: 12px 0 0;
    }
    .halves-score {
      display: flex;
      flex-wrap: wrap;
      gap: 4px var(--sfl-gap);
      justify-content: center;
      margin: 12px 0 0;
    }
    .halves-score > span {
      display: inline-flex;
      gap: 6px;
      align-items: baseline;
    }
    .charts:empty {
      display: none;
    }
    .panel {
      padding: 20px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    /* Under the score, on the black of the board */
    .stars {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid var(--sfl-border);
    }
    .mvps {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
      gap: 14px 20px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .mvps > li {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .who {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: break-word;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin: 16px 0 0;
      padding: 0;
      list-style: none;
    }
    .squads {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
      gap: var(--sfl-gap);
      align-items: start;
    }
    .squad {
      border-top: 4px solid var(--team);
    }
    .squad > header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
      margin-bottom: 14px;
    }
    .squad h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h2-compact) var(--sfl-font-head);
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(124px, 1fr));
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cards > li {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      min-width: 0;
      padding: 12px 6px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      text-align: center;
    }
    .cards .name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 4px 6px;
      max-width: 100%;
      font-weight: 700;
      line-height: 1.25;
    }
    .cards .name a {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .cards .role {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 4px 8px;
    }
    .did {
      color: var(--sfl-accent);
      font-size: var(--sfl-fs-sm);
      font-weight: 700;
    }
    .fans {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fans > li {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      padding: 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .scarf {
      display: grid;
      place-items: center;
      flex: none;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: var(--sfl-chip);
    }
    @media (max-width: 640px) {
      .panel {
        padding: 14px 12px;
      }
      .cards {
        grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      }
      .cards > li {
        padding: 12px 4px;
      }
      .cards .name {
        font-size: var(--sfl-fs-sm);
      }
    }
    .unpublished {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sfl-gap);
      margin: 0;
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
    <div
      class="k-page k-page--loose"
      [class.waits]="albumPending()"
    >
      <nav
        class="k-small k-muted"
        [attr.aria-label]="t().path"
      >
        <a [routerLink]="'/games' | sflPage">{{ t().games }}</a>
        / {{ seasonName() }} / {{ title() }}
      </nav>

      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (failed()) {
        <sfl-state
          kind="error"
          [title]="t().failed"
          [text]="t().failedText"
        >
          <button
            sflBtn
            type="button"
            (click)="load()"
          >
            {{ t().again }}
          </button>
        </sfl-state>
      } @else if (upcoming(); as d) {
        <!-- A game ahead with its captains named: the announcement (S10.149) -->
        <sfl-page-head
          [title]="title()"
          [lead]="t().lead(d.date, seasonName())"
        >
          @if (unpublished() && canEdit()) {
            <a
              *sflPage="['/admin/wizard', season(), number()]"
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              {{ t().wizard }}
            </a>
          }
        </sfl-page-head>
        <p data-upcoming>
          {{ t().notPlayed(d.a.name, d.b.name) }}
        </p>
        @if (d.expected; as expected) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_FORECAST'"
            flag="FF_PUBLIC_GAME_FORECAST"
            [title]="t().sections.forecast"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-game-forecast
              [expected]="expected"
              [aName]="d.a.team"
              [bName]="d.b.team"
              [aPerson]="d.a.id"
              [bPerson]="d.b.id"
              [aColor]="d.a.color"
              [bColor]="d.b.color"
            />
          </sfl-section>
        }
        <sfl-section
          *sflFeature="'FF_PUBLIC_GAME_DUEL'"
          flag="FF_PUBLIC_GAME_DUEL"
          [title]="t().sections.duel"
        >
          <sfl-system-switch [season]="season()" />
          <sfl-captains-duel
            [duel]="d.duel"
            [aName]="d.a.name"
            [bName]="d.b.name"
            [aPerson]="d.a.id"
            [bPerson]="d.b.id"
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
            {{ t().allGames }}
          </a>
          @if (unpublished() && canEdit()) {
            <a
              *sflPage="['/admin/wizard', season(), number()]"
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              {{ t().wizard }}
            </a>
          }
        </sfl-state>
      } @else {
        @let v = view()!;
        <sfl-page-head
          [title]="title()"
          [lead]="t().lead(v.date, seasonName())"
        >
          @if (canEdit()) {
            <a
              *sflPage="['/admin/wizard', season(), number()]"
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              {{ t().edit }}
            </a>
          }
        </sfl-page-head>
        @if (friendly()) {
          <p
            class="k-small k-muted"
            data-friendly
          >
            {{ t().friendly }}
          </p>
        }
        @if (stage(); as s) {
          <!-- Only those who confirm games get it from the server (S10.164) -->
          <p
            class="unpublished"
            data-unpublished
          >
            <sfl-game-stage [stage]="s" />
            <span class="k-small k-muted">
              {{ t().unpublished }}
            </span>
          </p>
        }

        <!-- The score, the halves, the MVPs and what stands out (S10.182) -->
        <sfl-scoreboard
          *sflFeature="'FF_PUBLIC_GAME_SCOREBOARD'"
          [aName]="v.a.name"
          [bName]="v.b.name"
          [aPerson]="v.a.captainId"
          [bPerson]="v.b.captainId"
          [a]="v.a.score"
          [b]="v.b.score"
          [aSub]="t().drafts[0]"
          [bSub]="t().drafts[1]"
          [aColor]="v.a.color"
          [bColor]="v.b.color"
          [aNumber]="v.a.number"
          [bNumber]="v.b.number"
        >
          <span
            backdrop
            class="look"
          >
            <sfl-game-look [look]="v.look" />
          </span>
          @if (v.look !== 'plain') {
            <p class="look-label">
              <sfl-game-look-label [look]="v.look" />
            </p>
          }
          @if (v.halves) {
            <!-- The score of each half from the goal order and the half-time (S10.104) -->
            <p
              class="halves-score"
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
          @if (v.facts.length) {
            <ul
              class="facts"
              [attr.aria-label]="t().sections.facts"
              data-facts
            >
              @for (f of v.facts; track f.text) {
                <li>
                  <sfl-badge [tone]="$first && !$last ? 'outline' : 'default'">
                    @if (f.team) {
                      <sfl-team-name
                        [name]="f.team"
                        [person]="f.captainId"
                      />
                    }
                    {{ f.text }}
                  </sfl-badge>
                </li>
              }
            </ul>
          }
          @if (v.mvp.length) {
            <section
              *sflFeature="'FF_PUBLIC_GAME_MVP'"
              class="stars"
              aria-label="MVP"
            >
              <ul
                class="mvps"
                data-mvp
              >
                @for (m of v.mvp; track m.id) {
                  <li [attr.data-medal]="m.place">
                    @if (m.place) {
                      <sfl-mvp-medal
                        [place]="m.place"
                        [size]="36"
                        [decorative]="true"
                      />
                    }
                    <sfl-shirt
                      [color]="m.color"
                      [number]="m.number"
                      [size]="48"
                    />
                    <span class="who">
                      <span>
                        @if (m.page) {
                          <a [routerLink]="['/players', m.page] | sflPage">
                            <b>
                              <sfl-person-name
                                [of]="m.page"
                                [text]="m.name"
                              />
                            </b>
                          </a>
                        } @else {
                          <b>{{ m.name }}</b>
                        }
                        @if (m.invited) {
                          &ngsp;
                          <sfl-badge tone="outline">
                            {{ t().invited }}
                          </sfl-badge>
                        }
                        @if (m.deceased) {
                          <sfl-memorial-ribbon />
                        }
                        @if (m.reason) {
                          <sfl-info-tip [label]="t().why(m.name)">
                            {{ m.reason }}
                          </sfl-info-tip>
                        }
                      </span>
                      <span class="k-small k-muted">
                        {{ m.medal }}
                        @if (m.did) {
                          · {{ m.did }}
                        }
                      </span>
                    </span>
                  </li>
                }
              </ul>
            </section>
          }
        </sfl-scoreboard>

        <!-- The album of the game right under the score (S15.21) -->
        @if (photos().length) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_MEDIA'"
            flag="FF_PUBLIC_GAME_MEDIA"
            [title]="t().sections.media"
          >
            <sfl-game-album
              [media]="photos()"
              [people]="people()"
              [tags]="tagNames()"
            />
            <a
              *sflPage="'/media'"
              class="k-link"
              routerLink="/media"
              [queryParams]="{ season: photos()[0].season, game: gameId() }"
            >
              {{ t().photos }}
            </a>
          </sfl-section>
        }

        <!-- The order of the sections: S10.150, S10.149, S10.182 -->
        @if (v.forecast; as f) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_FORECAST'"
            flag="FF_PUBLIC_GAME_FORECAST"
            [title]="t().sections.reality"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-game-forecast
              [expected]="f.expected"
              [real]="f.real"
              [aName]="v.a.name"
              [bName]="v.b.name"
              [aPerson]="v.a.captainId"
              [bPerson]="v.b.captainId"
              [aColor]="v.a.color"
              [bColor]="v.b.color"
            />
          </sfl-section>
        }
        <sfl-section
          *sflFeature="'FF_PUBLIC_GAME_EVENTS'"
          class="panel"
          flag="FF_PUBLIC_GAME_EVENTS"
          [title]="t().sections.course"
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
                  <sfl-badge>
                    <sfl-team-name
                      [name]="s.team"
                      [person]="s.captainId"
                    />
                  </sfl-badge>
                  <span class="k-grow">
                    <sfl-person-name
                      [of]="s.id"
                      [text]="s.name"
                    />
                  </span>
                  &ngsp;
                  <span class="k-small k-muted">{{ s.text }}</span>
                </li>
              } @empty {
                <li class="k-muted">{{ kit().goals.none }}</li>
              }
            </ul>
            @if (v.scorers.length && !friendly()) {
              <p class="k-hint">
                {{ t().noOrder }}
              </p>
            }
          }
          <!-- What a goal weighs is of the rating -->
          @if (v.scorers.length && !friendly()) {
            <sfl-goal-legend [items]="v.legend" />
          }
        </sfl-section>

        @if (v.goalKinds.length) {
          <div class="k-grid charts">
            @if (v.timeline.length) {
              <sfl-section
                *sflFeature="'FF_PUBLIC_GAME_GOAL_CHART'"
                class="panel"
                flag="FF_PUBLIC_GAME_GOAL_CHART"
                [title]="t().sections.score"
              >
                <sfl-score-steps
                  [steps]="v.steps"
                  [breakAfter]="v.halfTimeAfter"
                  [aName]="v.a.name"
                  [bName]="v.b.name"
                  [aPerson]="v.a.captainId"
                  [bPerson]="v.b.captainId"
                  [aColor]="v.a.color"
                  [bColor]="v.b.color"
                />
              </sfl-section>
            }
            <sfl-section
              *sflFeature="'FF_PUBLIC_GAME_GOAL_KINDS'"
              class="panel"
              flag="FF_PUBLIC_GAME_GOAL_KINDS"
              [title]="t().sections.kinds"
            >
              <sfl-paired-bars
                [label]="t().sections.kinds"
                [rows]="v.goalKinds"
                [aName]="v.a.name"
                [bName]="v.b.name"
                [aPerson]="v.a.captainId"
                [bPerson]="v.b.captainId"
                [aColor]="v.a.color"
                [bColor]="v.b.color"
              />
            </sfl-section>
          </div>
        }

        @if (duel(); as d) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_DUEL'"
            flag="FF_PUBLIC_GAME_DUEL"
            [title]="t().sections.duel"
          >
            <sfl-system-switch [season]="season()" />
            <sfl-captains-duel
              [duel]="d.duel"
              [aName]="d.a.name"
              [bName]="d.b.name"
              [aPerson]="d.a.id"
              [bPerson]="d.b.id"
              [aColor]="d.a.color"
              [bColor]="d.b.color"
            />
          </sfl-section>
        }

        <sfl-section
          *sflFeature="'FF_PUBLIC_GAME_MAP'"
          flag="FF_PUBLIC_GAME_MAP"
          [title]="t().sections.map"
        >
          <!-- DUMMY (FF_PUBLIC_GAME_MAP): positions on the pitch (x, y) are not stored (S10.38) -->
          <sfl-pitch [players]="lineup" />
          <p class="k-hint">
            {{ t().mapHint }}
          </p>
        </sfl-section>

        <sfl-section
          *sflFeature="'FF_PUBLIC_GAME_SQUADS'"
          flag="FF_PUBLIC_GAME_SQUADS"
          [title]="t().sections.squads"
        >
          <div class="squads">
            @for (s of v.squads; track s.draft) {
              <div
                class="panel squad"
                [style.--team]="s.color"
                data-squad
              >
                <header>
                  <h3>
                    <sfl-team-name
                      [name]="s.title"
                      [person]="s.captainId"
                    />
                  </h3>
                  <span class="k-small k-muted">
                    {{ s.draft }} · {{ t().players(s.players.length) }}
                  </span>
                </header>
                <ul class="cards">
                  @for (p of s.players; track p.id) {
                    <li>
                      <sfl-shirt
                        [color]="s.color"
                        [number]="p.number"
                        [size]="56"
                        [captain]="!!p.captain"
                        [named]="true"
                      />
                      <span class="name">
                        @if (p.page) {
                          <a [routerLink]="['/players', p.page] | sflPage">
                            <sfl-person-name
                              [of]="p.page"
                              [text]="p.name"
                            />
                          </a>
                        } @else {
                          <span>{{ p.name }}</span>
                        }
                        @if (p.invited) {
                          &ngsp;
                          <sfl-badge tone="outline">
                            {{ t().invited }}
                          </sfl-badge>
                        }
                        &ngsp;
                        @if (p.deceased) {
                          <sfl-memorial-ribbon />
                        }
                        @if (p.captain) {
                          <sfl-badge
                            tone="accent"
                            [title]="t().captain"
                          >
                            C
                            <span class="k-visually-hidden">
                              , {{ t().captain }}
                            </span>
                          </sfl-badge>
                        }
                        @if (p.medalPlace) {
                          <sfl-mvp-medal [place]="p.medalPlace" />
                        }
                      </span>
                      <span class="role k-small k-muted">
                        @if (v.positions) {
                          <sfl-position-badge
                            [role]="p.pos"
                            [detail]="p.posDetail"
                            empty=""
                          />
                        }
                        @if (!p.captain) {
                          <span
                            *sflFeature="'FF_PUBLIC_GAME_PICK_ORDER'"
                            data-pick
                          >
                            {{ t().pick(p.pick) }}
                          </span>
                        }
                      </span>
                      @if (p.did) {
                        <span
                          class="did"
                          data-did
                        >
                          {{ p.did }}
                        </span>
                      }
                      @if (p.halves) {
                        <span class="k-small k-muted">{{ p.halves }}</span>
                      }
                      @if (p.transfer) {
                        <span
                          class="k-small k-muted"
                          data-transfer
                        >
                          {{ p.transfer }}
                        </span>
                      }
                      @if (p.injured) {
                        <span
                          class="k-small k-muted"
                          data-injured
                        >
                          ✚ {{ p.injured }}
                        </span>
                      }
                    </li>
                  }
                </ul>
              </div>
            }
          </div>
        </sfl-section>

        @if (v.story) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_STORY'"
            flag="FF_PUBLIC_GAME_STORY"
            [title]="t().sections.story"
          >
            <sfl-game-story
              [text]="v.story"
              [author]="v.storyAuthor"
              [authorPlayer]="v.storyAuthorPlayerId"
              [authorFan]="v.storyAuthorFan"
              [authorDeceased]="!!v.storyAuthorDeceased"
            />
          </sfl-section>
        }

        @if (tags().length) {
          <sfl-section [title]="t().sections.tags">
            <sfl-tag-chips [tags]="tags()" />
          </sfl-section>
        }

        @if (v.fans.length) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_FANS'"
            class="panel"
            flag="FF_PUBLIC_GAME_FANS"
            [title]="t().sections.fans(v.fans.length)"
          >
            <ul
              class="fans"
              data-fans
            >
              @for (f of v.fans; track f.key) {
                <li>
                  <span class="scarf"><sfl-fan-mark [size]="28" /></span>
                  <span class="who">
                    <span>
                      @if (f.playerId) {
                        <a [routerLink]="['/players', f.playerId] | sflPage">
                          <b>
                            <sfl-person-name
                              [of]="f.playerId"
                              [text]="f.name"
                            />
                          </b>
                        </a>
                      } @else {
                        <b>
                          <sfl-person-name
                            [of]="f.playerId"
                            [text]="f.name"
                          />
                        </b>
                      }
                      @if (f.deceased) {
                        <sfl-memorial-ribbon />
                      }
                    </span>
                    <span class="k-small k-muted">
                      {{ f.games ? fanText(f.games) : t().fan }}
                    </span>
                  </span>
                </li>
              }
            </ul>
          </sfl-section>
        }

        @if (v.published) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_GAME_COMMENTS'"
            flag="FF_PUBLIC_GAME_COMMENTS"
            [title]="t().sections.comments"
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
              ← {{ league().game(Number(number()) - 1) }}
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
            {{ league().game(Number(number()) + 1) }} →
          </a>
        </div>
      }
    </div>
  `,
})
export class GameBoardPageComponent {
  protected readonly t = GAME_PAGE_TEXTS;
  protected readonly kit = KIT_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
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
  /** "Game 5"; a broken address is shown as it is. */
  protected readonly title = computed(() => LEAGUE_TEXTS().game(this.number()));
  protected readonly Number = Number;
  protected readonly lineup = LINEUP;
  protected readonly fanText = fanGamesText;
  protected readonly loading = computed(
    () => this.games.loading() || this.players.loading(),
  );

  protected readonly failed = computed(() => !!this.games.error());
  /** `/games/details/abc/1` is a wrong link: there is no next or previous game to offer. */
  protected readonly validAddress = computed(
    () =>
      Number(this.season()) > 0 &&
      Number(this.number()) > 0 &&
      !this.friendly(),
  );
  protected readonly friendly = computed(
    () => !!friendlyDay(Number(this.number())),
  );

  constructor() {
    effect(() => this.load());
  }

  protected load() {
    const season = Number(this.season());
    if (season) {
      // The day of a friendly game is its number: that game alone is read (S10.228)
      if (this.friendly()) {
        if (!this.features.isOn('FF_PUBLIC_GAMES_FRIENDLY')) return;
        this.games.initGamesStore({ season, number: Number(this.number()) });
      } else this.games.initGamesStore({ season });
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
  /**
   * The photos and videos of the game; loaded again when another game is opened. Those of a game that
   * is not published come only to who keeps the photos, so its reviewers see the album too (S15.21).
   */
  private readonly albumOf = computed(() => {
    const gameId = this.gameId();
    if (!gameId || !this.features.isOn('FF_PUBLIC_GAME_MEDIA')) return null;
    const all = this.unpublished() && this.auth.can('media.manage');
    return JSON.stringify({ gameId, all });
  });
  private readonly album = toSignal(
    toObservable(this.albumOf).pipe(
      switchMap(asked => {
        if (!asked) return of({ asked, photos: [] });
        const { gameId, all } = JSON.parse(asked);
        return this.mediaService
          .find({
            gameId,
            sort: 'old',
            limit: ALBUM_MAX,
            ...(all ? { all, status: 'published' } : {}),
          })
          .pipe(
            catchError(() => of([])),
            map(photos => ({ asked, photos })),
          );
      }),
    ),
    { initialValue: { asked: null, photos: [] } },
  );
  protected readonly photos = computed(() => this.album().photos);
  /** The album stands over the other sections: they are seen when its height is known (S10.232). */
  protected readonly albumPending = computed(
    () => this.album().asked !== this.albumOf(),
  );

  private readonly tagsService = inject(TagsService);
  /** The tags of the league, read once; without them the page simply has no tags. */
  private readonly allTags = toSignal(
    toObservable(
      computed(() => this.features.isOn('FF_PUBLIC_PAGE_TAGS')),
    ).pipe(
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
    const t = GAME_PAGE_TEXTS();
    if (this.stage()) {
      return {
        title: t.empty,
        text: t.emptyText,
      };
    }
    return this.unpublished()
      ? {
          title: t.weekOff,
          text: t.weekOffText,
        }
      : {
          title: t.notFound,
          text: t.notFoundText,
        };
  });
  protected readonly tagNames = computed<MediaNames>(
    () =>
      new Map(
        this.allTags().map(t => [
          t.id,
          { label: t.label, link: ['/tags', t.slug] },
        ]),
      ),
  );
  protected readonly people = computed<MediaNames>(() =>
    playerLinks(this.players.playersEntities()),
  );
  private readonly names = computed(
    () =>
      new Map(this.players.playersEntities().map(p => [p.id, p.displayName])),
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
  /** The numbers of the shirts and the games as a fan. */
  private readonly numbers = computed(
    () =>
      new Map(
        this.players
          .playersEntities()
          .map(p => [p.id, { number: p.number, fanGames: p.fanGames?.career }]),
      ),
  );
  protected readonly view = computed(() => {
    const game = this.game();
    if (!game) return null;
    if (game.status !== 'published' && !(this.stage() && filled(game))) {
      return null;
    }
    return gameView(
      game,
      this.names(),
      this.system(),
      this.deceased(),
      this.numbers(),
    );
  });

  private readonly gameService = inject(GameService);
  private readonly features = inject(FeatureService);
  private readonly duelOn = computed(() =>
    this.features.isOn('FF_PUBLIC_GAME_DUEL'),
  );
  /** The address to ask the duel of: a published game or a Saturday that has not passed. */
  private readonly duelOf = computed(() => {
    if (!this.duelOn() || this.friendly() || this.loading() || this.failed())
      return '';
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

/** The whole album of a game; the server gives no more at once. */
const ALBUM_MAX = 200;

const filled = (game: IGameDTO) => game.statistics.length > 0;

const hasGoals = (game: IGameDTO) =>
  game.statistics.some(
    s => s.goalsByFoot + s.goalsByHead + s.goalsByPenalty + s.goalsByOwn > 0,
  );
