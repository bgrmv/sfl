import {
  PreferencesStore,
  openingSeason,
} from '@shared/store/preferences.store';
import { weeksInSeason } from '@sfl/domain';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import type {
  MediaDTO,
  PlayerProfileDTO,
  PlayerSeasonGamesDTO,
} from '@sfl/schemas';
import {
  type MediaNames,
  MediaService,
  PhotoGridComponent,
} from '@entities/media';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  PlayersService,
  PlayersStatsStore,
  captainedIn,
  captainRecord,
  mvpMedals,
  seasonSaturdays,
  formOf,
  formInjuredOf,
  numberCards,
  outcomesOf,
  playedSeasons,
  pointsPerGame,
  rankingRows,
  ratingOf,
  seasonMetadata,
  signed,
  PlayerChipComponent,
  PlayerHeaderComponent,
  isDeceased,
  isNew,
  lettersOf,
  pictureOf,
} from '@entities/player';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { TagChipsComponent, TagsService } from '@entities/tag';
import { fanGamesText, FeatureService, KIT } from '@shared/ui/kit';
import type { FanTallyDTO } from '@sfl/schemas';
import {
  colorRows,
  pairRows,
  positionRows,
  radarAxes,
} from '../model/profile-view';
import { figuresOf, saturdayGames } from '../model/player-summary';
import { type Fact, PlayerFactsComponent } from './player-facts';
import { PlayerSaturdaysComponent } from './player-saturdays';
import { PlayerTopComponent } from './player-top';
import { type PlayerYear, PlayerYearsComponent } from './player-years';

type Load<T> =
  { state: 'loading' } | { state: 'ok'; data: T | null } | { state: 'error' };
type SeasonLoad = Load<PlayerSeasonGamesDTO>;
type ProfileLoad = Load<PlayerProfileDTO>;

/**
 * Player page of the design. LIVE: header, numbers, points per game, form, sources of points,
 * Saturdays of the season, seasons table, results as captain (PlayersStatsStore), radar, positions
 * and team colours, opponents and allies (S10.58). DUMMY: head to head and first picks of a captain
 * (see `FF_PLAYER_CAPTAIN_H2_H`).
 */
@Component({
  selector: 'sfl-player-board-page',
  imports: [
    NgTemplateOutlet,
    PlayerFactsComponent,
    PlayerSaturdaysComponent,
    PlayerTopComponent,
    PlayerYearsComponent,
    TagChipsComponent,
    PhotoGridComponent,
    PlayerChipComponent,
    PlayerHeaderComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlayersService, PlayersStatsStore, MediaService],
  styles: `
    /* MVP medals of the footballer (S10.101): the place is on the icon, not only the colour */
    .medals {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px var(--sfl-gap);
      margin: var(--sfl-gap) 0 0;
      padding: 0;
      list-style: none;
    }
    .medals li {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-variant-numeric: tabular-nums;
    }
    .medals.inline {
      display: inline-flex;
      gap: 6px;
      margin: 0 0 0 6px;
      font-size: var(--sfl-fs-xs);
    }
    .medals b {
      color: var(--sfl-text);
    }
    .shirt {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 2px;
      /* A fill is not a text: the yellow team is yellow on beige too (S10.50) */
      --sfl-team-yellow: var(--sfl-fill);
    }
    .sat {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(13, minmax(0, 1fr));
      gap: 4px;
    }
    .sat li {
      aspect-ratio: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 2px;
      font-size: 12px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      border: 1px solid var(--sfl-border);
    }
    .sat li.played {
      background: var(--sfl-chip);
      border-color: transparent;
    }
    .sat li.played.win {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .sat li.missed {
      color: var(--sfl-muted);
    }
    .sat li.future {
      border-style: dashed;
    }
    /* The summary (S10.192) */
    .season {
      width: auto;
      min-height: 38px;
      padding-block: 4px;
    }
    .main,
    .quiet {
      display: grid;
      gap: var(--sfl-gap);
    }
    .main:not(.long) {
      grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
    }
    .quiet {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
    }
    .medal {
      padding: 6px 0;
    }
    @media (max-width: 900px) {
      .main:not(.long) {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  template: `
    <div class="k-page k-page--loose">
      <nav
        class="k-small k-muted"
        aria-label="Breadcrumb"
      >
        <a [routerLink]="'/stats' | sflPage">Players</a>
        / {{ player()?.displayName ?? '…' }}
      </nav>

      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (failed()) {
        <sfl-state
          kind="error"
          title="The player did not load"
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
      } @else if (!player()) {
        <sfl-state
          title="Player not found"
          text="The link is old or the player was removed."
        >
          <a
            *sflPage="'/stats'"
            sflBtn
            routerLink="/stats"
          >
            All players
          </a>
        </sfl-state>
      } @else {
        @let p = player()!;
        @if (summaryOn()) {
          <sfl-player-top
            [name]="p.displayName"
            [number]="p.number"
            [src]="pictureOf(p)"
            [letters]="lettersOf(p)"
            [deceased]="isDeceased(p)"
            [captain]="isCaptain()"
            [role]="role()"
            [facts]="facts()"
            [form]="form()"
            [formInjured]="formInjured()"
            [figures]="figures()"
          >
            @if (isNew(p)) {
              <sfl-badge
                tone="outline"
                title="The first five games in the league"
              >
                New
              </sfl-badge>
            }
            @if (fanGames()) {
              <sfl-fan-mark [text]="fanText(fanGames())" />
            }
          </sfl-player-top>
        } @else {
          <div
            *sflFeature="'FF_PLAYER_HEADER'"
            class="k-row"
            style="gap: 20px"
          >
            <sfl-player-header
              class="k-grow"
              [name]="p.displayName"
              [deceased]="isDeceased(p)"
              [src]="pictureOf(p)"
              [letters]="lettersOf(p)"
              [size]="96"
              [accent]="true"
              [level]="1"
            >
              @if (p.number) {
                <span>№ {{ p.number }}</span>
              }
              @if (isCaptain()) {
                <sfl-badge tone="accent">Captain</sfl-badge>
              }
              @if (isNew(p)) {
                <sfl-badge
                  tone="outline"
                  title="The first five games in the league"
                >
                  New
                </sfl-badge>
              }
              @if (fanGames()) {
                <sfl-fan-mark [text]="fanText(fanGames())" />
              }
              <sfl-badge>
                {{ career()?.totalGames ?? 0 }} days in the league
              </sfl-badge>
            </sfl-player-header>
            <div class="k-row">
              <sfl-stat
                [label]="'Points · ' + season()"
                [value]="points()"
                [accent]="true"
                metric="points"
              />
              @if (rank()) {
                <sfl-stat
                  label="Rank"
                  [value]="'#' + rank()"
                  metric="place"
                />
              }
            </div>
            <a
              *sflPage="'/compare'"
              sflBtn
              variant="ghost"
              routerLink="/compare"
            >
              ⇄ Compare with another player
            </a>
          </div>
        }

        <div class="k-row">
          @if (!summaryOn() || tabs().length > 1) {
            <sfl-segmented
              label="Tab"
              [options]="tabs()"
              [value]="tab()"
              (changed)="tab.set($event)"
            />
          }
          @if (summaryOn()) {
            <select
              class="k-select season"
              aria-label="Season"
              (change)="pick(seasonKeyOf($any($event.target).value))"
            >
              @for (s of seasons(); track s) {
                <option
                  [value]="s"
                  [selected]="s === season()"
                >
                  {{ s }}
                </option>
              }
            </select>
          } @else {
            <sfl-segmented
              label="Season"
              [options]="seasons()"
              [value]="season()"
              (changed)="pick(seasonKeyOf($event))"
            />
          }
          <sfl-system-switch [season]="key()" />
          @if (summaryOn()) {
            <a
              *sflPage="'/compare'"
              sflBtn
              variant="ghost"
              routerLink="/compare"
            >
              ⇄ Compare
            </a>
          }
        </div>

        @if (tab() === 'Player') {
          @if (tags().length) {
            <sfl-tag-chips [tags]="tags()" />
          }
          @if (!summaryOn()) {
            <ng-container [ngTemplateOutlet]="media" />
          }

          @if (!meta()) {
            <sfl-state
              title="No games yet"
              [text]="
                'Numbers and charts appear here after the first published game. ' +
                nextSaturday
              "
            >
              <a
                *sflPage="'/games'"
                sflBtn
                size="sm"
                routerLink="/games"
              >
                Games of the league
              </a>
            </sfl-state>
          } @else if (summaryOn()) {
            <div
              class="main"
              [class.long]="key() === 'all' || saturdayRows().length > 20"
            >
              @if (key() !== 'all') {
                <sfl-card title="Saturday by Saturday">
                  @if (gamesFailed()) {
                    <sfl-state
                      kind="error"
                      title="The games did not load"
                      text="The server did not answer. Try again in a minute."
                    >
                      <button
                        sflBtn
                        type="button"
                        (click)="attempt.set(attempt() + 1)"
                      >
                        Try again
                      </button>
                    </sfl-state>
                  } @else if (gamesLoading()) {
                    <sfl-state kind="loading" />
                  } @else if (saturdayRows().length) {
                    <sfl-player-saturdays
                      [games]="saturdayRows()"
                      [season]="key()"
                    />
                  } @else {
                    <p class="k-muted k-small">No published games yet.</p>
                  }
                </sfl-card>
              }
              <sfl-card title="Season by season">
                <sfl-player-years
                  [years]="years()"
                  [current]="key()"
                  (chosen)="pick($event)"
                />
              </sfl-card>
            </div>
            <div class="quiet">
              <sfl-card title="Goals and assists">
                <sfl-player-facts [facts]="scored()" />
              </sfl-card>
              <sfl-card [title]="'The team with ' + p.displayName">
                <sfl-player-facts [facts]="withTeam()" />
              </sfl-card>
              <sfl-card title="MVP">
                @for (m of medals(); track m.place) {
                  @if (m.count) {
                    <div class="k-row medal">
                      <sfl-mvp-medal
                        [place]="m.place"
                        [size]="32"
                        [decorative]="true"
                      />
                      <span class="k-grow">{{ m.name }}</span>
                      <b>{{ m.count }}</b>
                    </div>
                  }
                }
                <sfl-player-facts [facts]="mvpFacts()" />
              </sfl-card>
              <ng-container [ngTemplateOutlet]="teams" />
              <ng-container [ngTemplateOutlet]="style" />
            </div>
          } @else {
            <sfl-section
              *sflFeature="'FF_PLAYER_NUMBERS'"
              flag="FF_PLAYER_NUMBERS"
              title="Numbers"
            >
              <div class="k-grid-sm">
                @for (n of numbers(); track n.label) {
                  <sfl-stat
                    [label]="n.label"
                    [value]="n.value"
                    [sub]="n.sub"
                    [metric]="n.metric"
                  />
                }
              </div>
              @if (medals().length) {
                <ul
                  class="medals"
                  aria-label="MVP medals"
                  data-medals
                >
                  @for (m of medals(); track m.place) {
                    <li>
                      <sfl-mvp-medal
                        [place]="m.place"
                        [size]="24"
                        [decorative]="true"
                      />
                      <b>{{ m.count }}</b>
                      <span class="k-muted">{{ m.name }}</span>
                    </li>
                  }
                </ul>
              }
              <p class="k-hint">
                +/− is team goals minus rival goals per game, summed. Balance is
                the outcome as a number: +1 a win, 0 a draw, −1 a loss. A header
                goal counts double. Every number follows the rating system
                chosen above; a season before S26/27 has the ancient one only.
              </p>
            </sfl-section>

            <sfl-section
              *sflFeature="'FF_PLAYER_CHARTS'"
              flag="FF_PLAYER_CHARTS"
              title="Form and trend"
            >
              <div class="k-grid">
                <sfl-card
                  [sub]="true"
                  title="Points per game"
                >
                  @if (gamesFailed()) {
                    <sfl-state
                      kind="error"
                      title="The games did not load"
                      text="The server did not answer. Try again in a minute."
                    >
                      <button
                        sflBtn
                        type="button"
                        (click)="attempt.set(attempt() + 1)"
                      >
                        Try again
                      </button>
                    </sfl-state>
                  } @else if (gamesLoading()) {
                    <sfl-state kind="loading" />
                  } @else if (bars().length) {
                    <sfl-bars
                      [bars]="bars()"
                      label="Points per game of the season"
                    />
                    <p class="k-hint">
                      Accent bars are wins; the label is the game number.
                    </p>
                  } @else if (key() === 'all' && lastSeason(); as last) {
                    <sfl-state
                      title="One season at a time"
                      text="Pick a season to see the points of every game."
                    >
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        Show {{ label(last) }}
                      </button>
                    </sfl-state>
                  } @else {
                    <p class="k-muted k-small">No published games yet.</p>
                  }
                </sfl-card>
                <sfl-card
                  [sub]="true"
                  title="Saturdays of the season"
                >
                  @if (gamesFailed()) {
                    <p class="k-muted k-small">The games did not load.</p>
                  } @else if (gamesLoading()) {
                    <sfl-state kind="loading" />
                  } @else if (saturdays().length) {
                    <ul
                      class="sat"
                      [attr.aria-label]="
                        saturdays().length +
                        ' Saturdays; the number is points in the game'
                      "
                    >
                      @for (w of saturdays(); track w.n) {
                        <li
                          [class]="w.state"
                          [class.win]="w.win"
                          [title]="
                            'Game ' +
                            w.n +
                            ': ' +
                            (w.state === 'played'
                              ? w.points + ' points' + (w.win ? ', win' : '')
                              : w.state === 'missed'
                                ? 'did not play'
                                : 'not played yet')
                          "
                        >
                          {{
                            w.state === 'played'
                              ? w.points
                              : w.state === 'missed'
                                ? '–'
                                : ''
                          }}
                        </li>
                      }
                    </ul>
                    <div class="k-row k-hint">
                      <span>Number: points</span>
                      <span>Accent: win</span>
                      <span>–: did not play</span>
                      <span>Empty: not played yet</span>
                    </div>
                  } @else if (key() === 'all' && lastSeason(); as last) {
                    <sfl-state
                      title="One season at a time"
                      text="Pick a season to see every Saturday: played, won or missed."
                    >
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        Show {{ label(last) }}
                      </button>
                    </sfl-state>
                  } @else {
                    <p class="k-muted k-small">No published games yet.</p>
                  }
                  <div class="k-row">
                    <span class="k-label">Last five</span>
                    <sfl-form-dots [form]="form()" />
                    <span class="k-small k-muted">
                      Best win streak: {{ bestStreak() }}
                    </span>
                  </div>
                </sfl-card>
                <ng-container [ngTemplateOutlet]="style" />
              </div>
            </sfl-section>

            <sfl-section
              *sflFeature="'FF_PLAYER_CHARTS'"
              title="Where the points come from"
            >
              <div class="k-grid">
                <sfl-card
                  [sub]="true"
                  title="Points by source, season"
                >
                  @for (s of sources(); track s.t) {
                    <div class="k-row k-between">
                      <span>{{ s.t }}</span>
                      <b class="k-num">{{ s.v }}</b>
                    </div>
                  }
                </sfl-card>
                <sfl-card
                  [sub]="true"
                  title="First and second draft"
                >
                  <sfl-split-bar
                    [a]="draft().first"
                    [b]="draft().second"
                    aLabel="1st draft"
                    bLabel="2nd draft"
                  />
                  <p class="k-hint">
                    Games played in the team that picked first or second.
                  </p>
                </sfl-card>
                <ng-container [ngTemplateOutlet]="teams" />
              </div>
            </sfl-section>
          }

          @if (meta()) {
            <sfl-section
              *sflFeature="'FF_PLAYER_RIVALS'"
              flag="FF_PLAYER_RIVALS"
              title="Opponents and allies"
            >
              @if (profileFailed()) {
                <ng-container [ngTemplateOutlet]="profileError" />
              } @else if (profileLoading()) {
                <sfl-state kind="loading" />
              } @else if (opponents().length || allies().length) {
                <div class="k-grid">
                  <sfl-card
                    [sub]="true"
                    title="Toughest opponents"
                  >
                    <ul class="k-list">
                      @for (r of opponents(); track r.player.id) {
                        <li>
                          <sfl-player-chip
                            class="k-grow"
                            [name]="r.player.displayName"
                            [playerId]="r.player.id"
                            [src]="pictureOf(r.player)"
                            [letters]="lettersOf(r.player)"
                            [deceased]="isDeceased(r.player)"
                            [size]="28"
                          />
                          <span class="k-muted k-small">{{ r.rec }}</span>
                          <b>{{ r.pct }}%</b>
                        </li>
                      } @empty {
                        <li class="k-muted">Nobody yet.</li>
                      }
                    </ul>
                    <p class="k-hint">
                      Win rate of {{ p.displayName }} when this player was in
                      the other team. At least 5 games.
                    </p>
                  </sfl-card>
                  <sfl-card
                    [sub]="true"
                    title="Best allies"
                  >
                    <ul class="k-list">
                      @for (r of allies(); track r.player.id) {
                        <li>
                          <sfl-player-chip
                            class="k-grow"
                            [name]="r.player.displayName"
                            [playerId]="r.player.id"
                            [src]="pictureOf(r.player)"
                            [letters]="lettersOf(r.player)"
                            [deceased]="isDeceased(r.player)"
                            [size]="28"
                          />
                          <span class="k-muted k-small">{{ r.rec }}</span>
                          <b>{{ r.pct }}%</b>
                        </li>
                      } @empty {
                        <li class="k-muted">Nobody yet.</li>
                      }
                    </ul>
                    <p class="k-hint">
                      Win rate of {{ p.displayName }} when this player was in
                      the same team. At least 5 games.
                    </p>
                  </sfl-card>
                </div>
              } @else {
                <sfl-state
                  title="Not enough games yet"
                  text="Opponents and allies need at least 5 games with the same player."
                >
                  @if (key() !== 'all') {
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      (click)="pick('all')"
                    >
                      Show all time
                    </button>
                  }
                </sfl-state>
              }
            </sfl-section>
          }

          @if (summaryOn()) {
            <ng-container [ngTemplateOutlet]="media" />
          }

          <sfl-section
            *sflFeature="'FF_PLAYER_SEASONS'"
            flag="FF_PLAYER_SEASONS"
            title="Seasons"
          >
            <div class="k-scroll">
              <table class="k-table">
                <caption class="k-visually-hidden">
                  Statistics by season
                </caption>
                <thead>
                  <tr>
                    <th
                      sflSortKey="year"
                      [query]="tq"
                    >
                      Season
                    </th>
                    <th
                      sflSortKey="games"
                      [query]="tq"
                      class="r"
                    >
                      Days
                      <sfl-metric-hint metric="games" />
                    </th>
                    <th
                      sflSortKey="goals"
                      [query]="tq"
                      class="r"
                    >
                      Goals
                      <sfl-metric-hint metric="goals" />
                    </th>
                    <th
                      sflSortKey="assists"
                      [query]="tq"
                      class="r"
                    >
                      Assists
                      <sfl-metric-hint metric="assists" />
                    </th>
                    <th
                      sflSortKey="points"
                      [query]="tq"
                      class="r"
                    >
                      Points
                      <sfl-metric-hint metric="points" />
                    </th>
                    <th
                      sflSortKey="pm"
                      [query]="tq"
                      class="r"
                    >
                      +/−
                      <sfl-metric-hint metric="plusMinus" />
                    </th>
                    <th
                      sflSortKey="mvp"
                      [query]="tq"
                      class="r"
                    >
                      MVP
                      <sfl-metric-hint metric="mvp" />
                    </th>
                    <th
                      sflSortKey="lr"
                      [query]="tq"
                      class="r"
                    >
                      Balance
                      <sfl-metric-hint metric="balance" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of sortedSeasons(); track s.season) {
                    <tr>
                      <td>{{ s.season }}</td>
                      <td class="r">{{ s.games }}</td>
                      <td class="r">{{ s.goals }}</td>
                      <td class="r">{{ s.assists }}</td>
                      <td class="r">{{ s.points }}</td>
                      <td class="r">{{ signed(s.pm) }}</td>
                      <td class="r">
                        {{ s.mvp }}
                        @if (s.medals.length) {
                          <span
                            class="medals inline"
                            role="img"
                            [attr.aria-label]="s.medalsText"
                            [title]="s.medalsText"
                          >
                            @for (m of s.medals; track m.place) {
                              @if (m.count) {
                                <span>
                                  <sfl-mvp-medal
                                    [place]="m.place"
                                    [size]="18"
                                    [decorative]="true"
                                  />
                                  {{ m.count }}
                                </span>
                              }
                            }
                          </span>
                        }
                      </td>
                      <td class="r">{{ signed(s.lr) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="k-hint">
              Days are the Saturdays the player took part in. Only published
              games count.
            </p>
          </sfl-section>
        } @else {
          <sfl-section
            *sflFeature="'FF_PLAYER_CAPTAIN_TAB'"
            flag="FF_PLAYER_CAPTAIN_TAB"
            title="Results"
          >
            <div class="k-grid">
              <sfl-card
                [sub]="true"
                title="Results as captain, by season"
              >
                <ul class="k-list">
                  @for (r of captainRows(); track r.y) {
                    <li>
                      <b>{{ r.y }}</b>
                      <span class="k-grow"></span>
                      {{ r.w }} W · {{ r.d }} D · {{ r.l }} L · {{ r.rate }}%
                    </li>
                  } @empty {
                    <li class="k-muted">No games as captain yet.</li>
                  }
                </ul>
                <p class="k-hint">
                  W win, D draw, L loss. Only published games count.
                </p>
              </sfl-card>
            </div>
          </sfl-section>
          <sfl-section
            *sflFeature="'FF_PLAYER_CAPTAIN_H2_H'"
            flag="FF_PLAYER_CAPTAIN_H2_H"
            title="Rival captains and picks"
          >
            <!-- DUMMY (FF_PLAYER_CAPTAIN_H2_H): needs the captains of every game and the draft order -->
            <div class="k-scroll">
              <table class="k-table">
                <caption class="k-visually-hidden">
                  Record against other captains
                </caption>
                <thead>
                  <tr>
                    <th>Captain</th>
                    <th class="r">Games</th>
                    <th class="r">W–D–L</th>
                    <th class="r">+/−</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Wolf</td>
                    <td class="r">8</td>
                    <td class="r">4–1–3</td>
                    <td class="r">+2</td>
                  </tr>
                  <tr>
                    <td>Tank</td>
                    <td class="r">7</td>
                    <td class="r">3–2–2</td>
                    <td class="r">+1</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </sfl-section>
        }
      }
      <ng-template #media>
        @if (photos().length) {
          <sfl-section
            *sflFeature="'FF_PLAYER_MEDIA'"
            flag="FF_PLAYER_MEDIA"
            title="Photo and video"
          >
            <sfl-photo-grid
              [photos]="photos()"
              [people]="people()"
            />
            <a
              *sflPage="'/media'"
              class="k-link"
              routerLink="/media"
              [queryParams]="{ players: id() }"
            >
              All with this player
            </a>
          </sfl-section>
        }
      </ng-template>
      <ng-template #style>
        <sfl-card
          *sflFeature="'FF_PLAYER_RADAR'"
          flag="FF_PLAYER_RADAR"
          [sub]="!summaryOn()"
          title="Style of play"
        >
          @if (profileFailed()) {
            <ng-container [ngTemplateOutlet]="profileError" />
          } @else if (profileLoading()) {
            <sfl-state kind="loading" />
          } @else if (radar().length) {
            <sfl-radar [axes]="radar()" />
            <p class="k-hint">
              The edge is the best of the league, the dashed line is the league
              average. Per game; presence is the share of the league games.
            </p>
          } @else {
            <p class="k-muted k-small">No published games yet.</p>
          }
        </sfl-card>
      </ng-template>
      <ng-template #teams>
        <sfl-card
          *sflFeature="'FF_PLAYER_TEAMS'"
          flag="FF_PLAYER_TEAMS"
          [sub]="!summaryOn()"
          title="Positions and teams"
        >
          @if (profileFailed()) {
            <ng-container [ngTemplateOutlet]="profileError" />
          } @else if (profileLoading()) {
            <sfl-state kind="loading" />
          } @else {
            @for (p of positions(); track p.role) {
              <div class="k-row k-between">
                <span>{{ p.name }}</span>
                <b class="k-num">{{ p.pct }}%</b>
              </div>
            }
            @for (c of colors(); track c.name) {
              <div class="k-row k-between">
                <span>
                  <span
                    class="shirt"
                    [style.background]="c.color"
                  ></span>
                  {{ c.name }}
                </span>
                <span>
                  <span class="k-muted k-small">{{ c.rec }}</span>
                  <b class="k-num">&ngsp;{{ c.pct }}%</b>
                </span>
              </div>
            }
            <p class="k-hint">
              @if (positions().length) {
                Position: share of the games started in it, from S26/27.
              }
              Team colour: wins–draws–losses and the win rate.
            </p>
          }
        </sfl-card>
      </ng-template>
      <ng-template #profileError>
        <sfl-state
          kind="error"
          title="This block did not load"
          text="The server did not answer. Try again in a minute."
        >
          <button
            sflBtn
            type="button"
            (click)="attempt.set(attempt() + 1)"
          >
            Try again
          </button>
        </sfl-state>
      </ng-template>
    </div>
  `,
})
export class PlayerBoardPageComponent {
  private readonly store = inject(PlayersStatsStore);
  readonly id = input('');
  private readonly mediaService = inject(MediaService);
  private readonly playersService = inject(PlayersService);
  private readonly features = inject(FeatureService);
  /** The look of S10.192: who he is and how he plays first, the rest quieter below. */
  protected readonly summaryOn = computed(() =>
    this.features.isOn('FF_PLAYER_SUMMARY'),
  );
  private readonly chartsOn = computed(
    () => this.summaryOn() || this.features.isOn('FF_PLAYER_CHARTS'),
  );
  /** The captain tab opens only when a block of it is on. */
  private readonly captainTabOn = computed(
    () =>
      this.features.isOn('FF_PLAYER_CAPTAIN_TAB') ||
      this.features.isOn('FF_PLAYER_CAPTAIN_H2_H'),
  );
  /** The photos of the player; loaded again when another player is opened. */
  protected readonly photos = toSignal(
    toObservable(
      computed(() => (this.features.isOn('FF_PLAYER_MEDIA') ? this.id() : '')),
    ).pipe(
      switchMap(playerId =>
        playerId
          ? this.mediaService.find({ playerIds: [playerId], limit: 12 })
          : of([] as MediaDTO[]),
      ),
      catchError(() => of([] as MediaDTO[])),
    ),
    { initialValue: [] as MediaDTO[] },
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
    const ids = new Set(this.player()?.tagIds ?? []);
    return this.allTags().filter(tag => ids.has(tag.id));
  });
  protected readonly people = computed<MediaNames>(
    () =>
      new Map(
        this.store
          .playersEntities()
          .map(p => [p.id, { label: p.displayName, link: ['/players', p.id] }]),
      ),
  );
  protected readonly seasonKeyOf = seasonKeyOf;
  protected readonly lettersOf = lettersOf;
  protected readonly pictureOf = pictureOf;
  protected readonly isDeceased = isDeceased;
  protected readonly isNew = isNew;
  protected readonly loading = this.store.loading;
  protected readonly failed = computed(() => !!this.store.error());
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );
  protected readonly tab = signal('Player');
  protected readonly picked = signal<string | null>(null);

  protected readonly player = computed(
    () => this.store.playersEntities().find(p => p.id === this.id()) ?? null,
  );
  /** The games the person of the player came to as a fan, over the career (S10.141). */
  protected readonly fanGames = computed(
    () =>
      (this.player() as { fanGames?: FanTallyDTO } | null)?.fanGames?.career ??
      0,
  );
  protected readonly fanText = fanGamesText;
  /** Led a team in a game of his career (S10.135). */
  protected readonly isCaptain = computed(() => {
    const p = this.player();
    return p ? captainedIn(p) : false;
  });
  protected readonly tabs = computed(() =>
    this.captainTabOn() && this.isCaptain()
      ? ['Player', 'As captain']
      : ['Player'],
  );
  private readonly keys = computed(() => {
    const p = this.player();
    return p ? [...playedSeasons(p), 'all'] : ['all'];
  });
  protected readonly seasons = computed(() => this.keys().map(seasonLabel));
  private readonly preferences = inject(PreferencesStore);
  protected readonly key = computed(
    () =>
      this.picked() ?? openingSeason(this.preferences.current(), this.keys()),
  );
  protected pick(key: string) {
    this.picked.set(key);
    this.preferences.opened(key);
  }
  protected readonly label = seasonLabel;
  /** The season an all-time view offers for what is drawn by season (S10.167). */
  protected readonly lastSeason = computed(
    () => this.keys().find(k => k !== 'all') ?? null,
  );
  protected readonly nextSaturday = nextSaturdayText(new Date());
  protected readonly season = computed(() => seasonLabel(this.key()));

  protected readonly meta = computed(() => {
    const p = this.player();
    return p ? seasonMetadata(p, this.key()) : null;
  });
  protected readonly career = computed(() => {
    const p = this.player();
    return p ? seasonMetadata(p, 'all') : null;
  });
  private readonly ranking = computed(() =>
    rankingRows(this.store.playersEntities(), this.key(), this.system()),
  );
  protected readonly rank = computed(
    () => this.ranking().find(r => r.id === this.id())?.rank ?? null,
  );
  protected readonly points = computed(() => {
    const m = this.meta();
    return m ? ratingOf(m, this.system()).totalPoints : 0;
  });
  /** The medals of MVP of the footballer in the chosen season or the career (S10.101). */
  protected readonly medals = computed(() => {
    const m = this.meta();
    return m ? mvpMedals(m) : [];
  });
  protected readonly numbers = computed(() => {
    const m = this.meta();
    return m ? numberCards(m, this.system(), this.rank()) : [];
  });
  /** Counts the tries of the reader after a failure. */
  protected readonly attempt = signal(0);
  private readonly seasonAsked = computed(() => ({
    // The career has no chart of its games, a player unknown has no games
    id: this.player() && this.key() !== 'all' ? this.id() : null,
    season: this.key(),
    attempt: this.attempt(),
  }));
  /** The points of each game of the season shown (S10.163). */
  private readonly seasonGames = toSignal(
    toObservable(this.seasonAsked).pipe(
      switchMap(({ id, season }) =>
        id && this.chartsOn()
          ? this.playersService.seasonGames(id, season).pipe(
              map((data): SeasonLoad => ({ state: 'ok', data })),
              catchError(() => of<SeasonLoad>({ state: 'error' })),
              startWith<SeasonLoad>({ state: 'loading' }),
            )
          : of<SeasonLoad>({ state: 'ok', data: null }),
      ),
    ),
    { initialValue: { state: 'loading' } as SeasonLoad },
  );
  protected readonly gamesLoading = computed(
    () => this.seasonGames().state === 'loading',
  );
  protected readonly gamesFailed = computed(
    () => this.seasonGames().state === 'error',
  );
  private readonly seasonData = computed(() => {
    const load = this.seasonGames();
    return load.state === 'ok' ? load.data : null;
  });
  protected readonly bars = computed(() =>
    pointsPerGame(this.seasonData()?.games ?? [], this.system()),
  );
  protected readonly saturdays = computed(() => {
    const data = this.seasonData();
    return data
      ? seasonSaturdays(
          data.games,
          this.system(),
          weeksInSeason(data.season),
          data.lastNumber,
        )
      : [];
  });
  protected readonly bestStreak = computed(() => {
    const m = this.meta();
    return m
      ? (ratingOf(m, this.system()).gamesMaxWinStreak ?? m.gamesMaxWinStreak)
      : 0;
  });
  protected readonly form = computed(() =>
    this.meta() ? formOf(this.meta()!, this.system()) : '',
  );
  protected readonly sources = computed(() => {
    const m = this.meta();
    return m
      ? [
          { t: 'Goals by foot', v: m.totalGoalsByFoot },
          { t: 'Goals by head (×2 points)', v: m.totalGoalsByHead },
          { t: 'Penalties', v: m.totalGoalsByPenalty },
          { t: 'Assists', v: m.totalAssists },
          // The ancient system knows no own goals (GLOSSARY «Автогол»)
          ...(this.system() === 'Positional'
            ? [{ t: 'Own goals (−1 each)', v: m.totalGoalsByOwn }]
            : []),
        ]
      : [];
  });
  protected readonly seasonRows = computed(() => {
    const p = this.player();
    if (!p) {
      return [];
    }
    return playedSeasons(p).map(y => {
      const m = seasonMetadata(p, y)!;
      const r = ratingOf(m, systemOfSeason(this.chosen(), y));
      return {
        year: Number(y),
        season: seasonLabel(y),
        games: m.totalGames,
        goals: m.totalGoals,
        assists: m.totalAssists,
        points: r.totalPoints,
        pm: r.plusMinus,
        mvp: m.totalMvp,
        medals: mvpMedals(m),
        medalsText: mvpMedals(m)
          .map(x => `${x.name} ${x.count}`)
          .join(', '),
        lr: r.lastResult,
      };
    });
  });
  protected readonly tq = new TableQuery([]);
  protected readonly signed = signed;
  protected readonly sortedSeasons = computed(() =>
    this.tq.apply(this.seasonRows()),
  );
  protected readonly captainRows = computed(() => {
    const p = this.player();
    if (!p) {
      return [];
    }
    return playedSeasons(p)
      .map(y => ({
        y: seasonLabel(y),
        ...captainRecord(
          seasonMetadata(p, y)!,
          systemOfSeason(this.chosen(), y),
        ),
      }))
      .filter(r => r.games > 0);
  });
  protected readonly draft = computed(() => ({
    first: this.meta()?.totalPlayedAsFirstDraft ?? 0,
    second: this.meta()?.totalPlayedAsSecondDraft ?? 0,
  }));

  /** The blocks of how he plays share one request (S10.58). */
  private readonly profileOn = computed(
    () =>
      this.summaryOn() ||
      this.features.isOn('FF_PLAYER_RIVALS') ||
      (this.chartsOn() &&
        (this.features.isOn('FF_PLAYER_RADAR') ||
          this.features.isOn('FF_PLAYER_TEAMS'))),
  );
  private readonly profile = toSignal(
    toObservable(
      computed(() => ({
        id: this.meta() && this.profileOn() ? this.id() : null,
        season: this.key(),
        attempt: this.attempt(),
      })),
    ).pipe(
      switchMap(({ id, season }) =>
        id
          ? this.playersService.profile(id, season).pipe(
              map((data): ProfileLoad => ({ state: 'ok', data })),
              catchError(() => of<ProfileLoad>({ state: 'error' })),
              startWith<ProfileLoad>({ state: 'loading' }),
            )
          : of<ProfileLoad>({ state: 'ok', data: null }),
      ),
    ),
    { initialValue: { state: 'loading' } as ProfileLoad },
  );
  protected readonly profileLoading = computed(
    () => this.profile().state === 'loading',
  );
  protected readonly profileFailed = computed(
    () => this.profile().state === 'error',
  );
  private readonly profileData = computed(() => {
    const load = this.profile();
    return load.state === 'ok' ? load.data : null;
  });
  private readonly profileSystem = computed(() => {
    const data = this.profileData();
    return this.system() === 'Positional' ? data?.positional : data?.ancient;
  });
  protected readonly radar = computed(() =>
    radarAxes(this.profileSystem()?.style ?? []),
  );
  protected readonly positions = computed(() =>
    positionRows(this.profileData()?.positions ?? []),
  );
  protected readonly colors = computed(() => {
    const system = this.profileSystem();
    return system ? colorRows(system.colors) : [];
  });
  protected readonly opponents = computed(() =>
    pairRows(
      this.profileSystem()?.opponents ?? [],
      this.store.playersEntities(),
    ),
  );
  protected readonly allies = computed(() =>
    pairRows(this.profileSystem()?.allies ?? [], this.store.playersEntities()),
  );

  protected readonly figures = computed(() => {
    const m = this.meta();
    return m ? figuresOf(m, this.system(), this.rank(), this.ranking()) : [];
  });
  protected readonly formInjured = computed(() => {
    const m = this.meta();
    return m ? formInjuredOf(m, this.system()) : [];
  });
  protected readonly role = computed(() =>
    [this.isCaptain() ? 'Captain' : '', this.positions()[0]?.name ?? '']
      .filter(Boolean)
      .join(' · '),
  );
  protected readonly facts = computed(() => {
    const p = this.player();
    const games = this.career()?.totalGames ?? 0;
    const seasons = p ? playedSeasons(p).length : 0;
    return [
      p?.number ? `№ ${p.number}` : '',
      `${games} ${games === 1 ? 'game' : 'games'}` +
        (seasons > 1 ? ` in ${seasons} seasons` : ''),
    ]
      .filter(Boolean)
      .join(' · ');
  });
  protected readonly saturdayRows = computed(() => {
    const data = this.seasonData();
    return data ? saturdayGames(data, this.system()) : [];
  });
  protected readonly years = computed<PlayerYear[]>(() =>
    this.seasonRows()
      .map(s => ({ ...s, key: String(s.year) }))
      .reverse(),
  );
  protected readonly scored = computed<Fact[]>(() => {
    const m = this.meta();
    return m
      ? [
          { label: 'Goals by foot', value: m.totalGoalsByFoot },
          {
            label: 'Goals by head',
            note: 'count double',
            value: m.totalGoalsByHead,
          },
          { label: 'Penalties', value: m.totalGoalsByPenalty },
          { label: 'Assists', value: m.totalAssists, metric: 'assists' },
          { label: 'Own goals', value: m.totalGoalsByOwn, metric: 'ownGoals' },
        ]
      : [];
  });
  protected readonly withTeam = computed<Fact[]>(() => {
    const m = this.meta();
    if (!m) return [];
    const r = ratingOf(m, this.system());
    const o = outcomesOf(m, this.system());
    return [
      {
        label: 'Goal difference',
        value: signed(r.plusMinus),
        metric: 'plusMinus',
      },
      {
        label: 'Balance',
        note: `${o.won} won, ${o.draws} drawn, ${o.lost} lost`,
        value: signed(r.lastResult),
        metric: 'balance',
      },
      { label: 'Best win streak', value: this.bestStreak() },
      {
        label: '1st and 2nd draft',
        value: `${this.draft().first} / ${this.draft().second}`,
      },
    ];
  });
  protected readonly mvpFacts = computed<Fact[]>(() => [
    {
      label: this.key() === 'all' ? 'In the whole career' : 'In this season',
      value: this.meta()?.totalMvp ?? 0,
      metric: 'mvp',
    },
    ...(this.key() === 'all'
      ? []
      : [
          {
            label: 'In the whole career',
            value: this.career()?.totalMvp ?? 0,
          },
        ]),
  ]);

  protected load() {
    this.store.load();
  }
}
