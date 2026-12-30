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
import { EnumGameStatus, GameService } from '@entities/game';
import { RouterLink } from '@angular/router';
import {
  PlayersService,
  PlayersStatsStore,
  captainedIn,
  captainRecord,
  mvpMedals,
  seasonSaturdays,
  type SaturdayCell,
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
  playerLinks,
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
import { friendlyOf } from '../model/friendly';
import { figuresOf, saturdayGames } from '../model/player-summary';
import { type Fact, PlayerFactsComponent } from './player-facts';
import { PlayerSaturdaysComponent } from './player-saturdays';
import { PlayerTopComponent } from './player-top';
import { type PlayerYear, PlayerYearsComponent } from './player-years';
import { numberText, percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { PLAYER_PAGE_TEXTS } from '../i18n';

/** Not real: the block needs the captains of every game (FF_PUBLIC_PLAYER_CAPTAIN_H2_H). */
const MADE_UP_RIVALS = [
  { name: 'Wolf', games: 8, record: '4–1–3', diff: '+2' }, // i18n-same
  { name: 'Tank', games: 7, record: '3–2–2', diff: '+1' }, // i18n-same
];

type Load<T> =
  { state: 'loading' } | { state: 'ok'; data: T | null } | { state: 'error' };
type SeasonLoad = Load<PlayerSeasonGamesDTO>;
type ProfileLoad = Load<PlayerProfileDTO>;

/**
 * Player page of the design. LIVE: header, numbers, points per game, form, sources of points,
 * Saturdays of the season, seasons table, results as captain (PlayersStatsStore), radar, positions
 * and team colours, opponents and allies (S10.58). DUMMY: head to head and first picks of a captain
 * (see `FF_PUBLIC_PLAYER_CAPTAIN_H2_H`).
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
  providers: [GameService, PlayersService, PlayersStatsStore, MediaService],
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
        [attr.aria-label]="t().path"
      >
        <a [routerLink]="'/stats' | sflPage">{{ t().players }}</a>
        /
        <sfl-person-name
          [of]="player()?.id"
          [text]="player()?.displayName ?? '…'"
        />
      </nav>

      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (failed()) {
        <sfl-state
          kind="error"
          [title]="t().failed"
          [text]="t().later"
        >
          <button
            sflBtn
            type="button"
            (click)="load()"
          >
            {{ t().again }}
          </button>
        </sfl-state>
      } @else if (!player()) {
        <sfl-state
          [title]="t().notFound"
          [text]="t().notFoundText"
        >
          <a
            *sflPage="'/stats'"
            sflBtn
            routerLink="/stats"
          >
            {{ t().allPlayers }}
          </a>
        </sfl-state>
      } @else {
        @let p = player()!;
        @if (summaryOn()) {
          <sfl-player-top
            [person]="p.id"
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
                [title]="t().newcomerHint"
              >
                {{ t().newcomer }}
              </sfl-badge>
            }
            @if (fanGames()) {
              <sfl-fan-mark [text]="fanText(fanGames())" />
            }
          </sfl-player-top>
        } @else {
          <div
            *sflFeature="'FF_PUBLIC_PLAYER_HEADER'"
            class="k-row"
            style="gap: 20px"
          >
            <sfl-player-header
              class="k-grow"
              [person]="p.id"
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
                <sfl-badge tone="accent">{{ t().captain }}</sfl-badge>
              }
              @if (isNew(p)) {
                <sfl-badge
                  tone="outline"
                  [title]="t().newcomerHint"
                >
                  {{ t().newcomer }}
                </sfl-badge>
              }
              @if (fanGames()) {
                <sfl-fan-mark [text]="fanText(fanGames())" />
              }
              <sfl-badge>
                {{ t().inLeague(l().games(career()?.totalGames ?? 0)) }}
              </sfl-badge>
            </sfl-player-header>
            <div class="k-row">
              <sfl-stat
                [label]="t().pointsOf(season())"
                [value]="num(points())"
                [accent]="true"
                metric="points"
              />
              @if (rank()) {
                <sfl-stat
                  [label]="t().rank"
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
              ⇄ {{ t().compareWith }}
            </a>
          </div>
        }

        <div class="k-row">
          @if (!summaryOn() || tabs().length > 1) {
            <sfl-segmented
              [label]="t().tab"
              [labels]="t().tabs"
              [options]="tabs()"
              [value]="tab()"
              (changed)="tab.set($any($event))"
            />
          }
          @if (summaryOn()) {
            <select
              class="k-select season"
              [attr.aria-label]="t().season"
              (change)="pick($any($event.target).value)"
            >
              @for (k of keys(); track k) {
                <option
                  [value]="k"
                  [selected]="k === key()"
                >
                  {{ label(k) }}
                </option>
              }
            </select>
          } @else {
            <sfl-segmented
              [label]="t().season"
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
              ⇄ {{ t().compare }}
            </a>
          }
        </div>

        @if (tab() === 'player') {
          @if (tags().length) {
            <sfl-tag-chips [tags]="tags()" />
          }
          @if (!summaryOn()) {
            <ng-container [ngTemplateOutlet]="media" />
          }

          @if (!meta()) {
            <sfl-state
              [title]="t().none"
              [text]="t().noneText(nextSaturday())"
            >
              <a
                *sflPage="'/games'"
                sflBtn
                size="sm"
                routerLink="/games"
              >
                {{ t().leagueGames }}
              </a>
            </sfl-state>
          } @else if (summaryOn()) {
            <div
              class="main"
              [class.long]="key() === 'all' || saturdayRows().length > 20"
            >
              @if (key() !== 'all') {
                <sfl-card [title]="t().saturdayBySaturday">
                  @if (gamesFailed()) {
                    <sfl-state
                      kind="error"
                      [title]="t().gamesFailed"
                      [text]="t().later"
                    >
                      <button
                        sflBtn
                        type="button"
                        (click)="attempt.set(attempt() + 1)"
                      >
                        {{ t().again }}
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
                    <p class="k-muted k-small">{{ t().nonePublished }}</p>
                  }
                </sfl-card>
              }
              <sfl-card [title]="t().seasonBySeason">
                <sfl-player-years
                  [years]="years()"
                  [current]="key()"
                  (chosen)="pick($event)"
                />
              </sfl-card>
            </div>
            <div class="quiet">
              <sfl-card [title]="t().goalsAndAssists">
                <sfl-player-facts [facts]="scored()" />
              </sfl-card>
              <sfl-card
                [title]="t().teamWith(p.displayName)"
                [people]="[{ id: p.id, name: p.displayName }]"
              >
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
              *sflFeature="'FF_PUBLIC_PLAYER_NUMBERS'"
              flag="FF_PUBLIC_PLAYER_NUMBERS"
              [title]="t().numbers"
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
                  [attr.aria-label]="t().medals"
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
                {{ t().numbersHint }}
              </p>
            </sfl-section>

            <sfl-section
              *sflFeature="'FF_PUBLIC_PLAYER_CHARTS'"
              flag="FF_PUBLIC_PLAYER_CHARTS"
              [title]="t().charts"
            >
              <div class="k-grid">
                <sfl-card
                  [sub]="true"
                  [title]="t().perGame"
                >
                  @if (gamesFailed()) {
                    <sfl-state
                      kind="error"
                      [title]="t().gamesFailed"
                      [text]="t().later"
                    >
                      <button
                        sflBtn
                        type="button"
                        (click)="attempt.set(attempt() + 1)"
                      >
                        {{ t().again }}
                      </button>
                    </sfl-state>
                  } @else if (gamesLoading()) {
                    <sfl-state kind="loading" />
                  } @else if (bars().length) {
                    <sfl-bars
                      [bars]="bars()"
                      [label]="t().perGameLabel"
                    />
                    <p class="k-hint">
                      {{ t().perGameHint }}
                    </p>
                  } @else if (key() === 'all' && lastSeason(); as last) {
                    <sfl-state
                      [title]="t().oneSeason"
                      [text]="t().oneSeasonPoints"
                    >
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        {{ t().show(label(last)) }}
                      </button>
                    </sfl-state>
                  } @else {
                    <p class="k-muted k-small">{{ t().nonePublished }}</p>
                  }
                </sfl-card>
                <sfl-card
                  [sub]="true"
                  [title]="t().saturdays"
                >
                  @if (gamesFailed()) {
                    <p class="k-muted k-small">{{ t().gamesFailed }}</p>
                  } @else if (gamesLoading()) {
                    <sfl-state kind="loading" />
                  } @else if (saturdays().length) {
                    <ul
                      class="sat"
                      [attr.aria-label]="t().saturdaysLabel(saturdays().length)"
                    >
                      @for (w of saturdays(); track w.n) {
                        <li
                          [class]="w.state"
                          [class.win]="w.win"
                          [title]="cellText(w)"
                        >
                          {{
                            w.state === 'played'
                              ? num(w.points ?? 0)
                              : w.state === 'missed'
                                ? '–'
                                : ''
                          }}
                        </li>
                      }
                    </ul>
                    <div class="k-row k-hint">
                      <span>{{ t().legend.number }}</span>
                      <span>{{ t().legend.accent }}</span>
                      <span>{{ t().legend.missed }}</span>
                      <span>{{ t().legend.empty }}</span>
                    </div>
                  } @else if (key() === 'all' && lastSeason(); as last) {
                    <sfl-state
                      [title]="t().oneSeason"
                      [text]="t().oneSeasonSaturdays"
                    >
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        {{ t().show(label(last)) }}
                      </button>
                    </sfl-state>
                  } @else {
                    <p class="k-muted k-small">{{ t().nonePublished }}</p>
                  }
                  <div class="k-row">
                    <span class="k-label">{{ t().lastFive }}</span>
                    <sfl-form-dots [form]="form()" />
                    <span class="k-small k-muted">
                      {{ t().streak(bestStreak()) }}
                    </span>
                  </div>
                </sfl-card>
                <ng-container [ngTemplateOutlet]="style" />
              </div>
            </sfl-section>

            <sfl-section
              *sflFeature="'FF_PUBLIC_PLAYER_CHARTS'"
              [title]="t().sources"
            >
              <div class="k-grid">
                <sfl-card
                  [sub]="true"
                  [title]="t().bySource"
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
                  [title]="t().draft.title"
                >
                  <sfl-split-bar
                    [a]="draft().first"
                    [b]="draft().second"
                    [aLabel]="t().draft.first"
                    [bLabel]="t().draft.second"
                  />
                  <p class="k-hint">
                    {{ t().draft.hint }}
                  </p>
                </sfl-card>
                <ng-container [ngTemplateOutlet]="teams" />
              </div>
            </sfl-section>
          }

          @if (friendly(); as f) {
            <sfl-section
              flag="FF_PUBLIC_GAMES_FRIENDLY"
              [title]="t().friendly.title"
              data-friendly
            >
              <p class="k-small">
                {{ l().games(f.games) }} ·
                {{ t().friendly.record(f.goals, f.assists) }}
              </p>
              <p class="k-hint">{{ t().friendly.hint }}</p>
            </sfl-section>
          }

          @if (meta()) {
            <sfl-section
              *sflFeature="'FF_PUBLIC_PLAYER_RIVALS'"
              flag="FF_PUBLIC_PLAYER_RIVALS"
              [title]="t().rivals.title"
            >
              @if (profileFailed()) {
                <ng-container [ngTemplateOutlet]="profileError" />
              } @else if (profileLoading()) {
                <sfl-state kind="loading" />
              } @else if (opponents().length || allies().length) {
                <div class="k-grid">
                  <sfl-card
                    [sub]="true"
                    [title]="t().rivals.opponents"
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
                          <b>{{ percent(r.pct / 100) }}</b>
                        </li>
                      } @empty {
                        <li class="k-muted">{{ t().rivals.nobody }}</li>
                      }
                    </ul>
                    <p class="k-hint">
                      {{ t().rivals.opponentsHint }}
                    </p>
                  </sfl-card>
                  <sfl-card
                    [sub]="true"
                    [title]="t().rivals.allies"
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
                          <b>{{ percent(r.pct / 100) }}</b>
                        </li>
                      } @empty {
                        <li class="k-muted">{{ t().rivals.nobody }}</li>
                      }
                    </ul>
                    <p class="k-hint">
                      {{ t().rivals.alliesHint }}
                    </p>
                  </sfl-card>
                </div>
              } @else {
                <sfl-state
                  [title]="t().rivals.few"
                  [text]="t().rivals.fewText"
                >
                  @if (key() !== 'all') {
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      (click)="pick('all')"
                    >
                      {{ t().rivals.allTime }}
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
            *sflFeature="'FF_PUBLIC_PLAYER_SEASONS'"
            flag="FF_PUBLIC_PLAYER_SEASONS"
            [title]="t().seasons"
          >
            <div class="k-scroll">
              <table class="k-table">
                <caption class="k-visually-hidden">
                  {{ t().seasonsCaption }}
                </caption>
                <thead>
                  <tr>
                    <th
                      sflSortKey="year"
                      [query]="tq"
                    >
                      {{ t().season }}
                    </th>
                    <th
                      sflSortKey="games"
                      [query]="tq"
                      class="r"
                    >
                      {{ m().games.short }}
                      <sfl-metric-hint metric="games" />
                    </th>
                    <th
                      sflSortKey="goals"
                      [query]="tq"
                      class="r"
                    >
                      {{ m().goals.short }}
                      <sfl-metric-hint metric="goals" />
                    </th>
                    <th
                      sflSortKey="assists"
                      [query]="tq"
                      class="r"
                    >
                      {{ m().assists.short }}
                      <sfl-metric-hint metric="assists" />
                    </th>
                    <th
                      sflSortKey="points"
                      [query]="tq"
                      class="r"
                    >
                      {{ m().points.short }}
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
                      {{ m().balance.short }}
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
                      <td class="r">{{ num(s.points) }}</td>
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
              {{ t().seasonsHint }}
            </p>
          </sfl-section>
        } @else {
          <sfl-section
            *sflFeature="'FF_PUBLIC_PLAYER_CAPTAIN_TAB'"
            flag="FF_PUBLIC_PLAYER_CAPTAIN_TAB"
            [title]="t().asCaptain.title"
          >
            <div class="k-grid">
              <sfl-card
                [sub]="true"
                [title]="t().asCaptain.bySeason"
              >
                <ul class="k-list">
                  @for (r of captainRows(); track r.y) {
                    <li>
                      <b>{{ r.y }}</b>
                      <span class="k-grow"></span>
                      {{ l().record(r.w, r.d, r.l) }} ·
                      {{ percent(r.rate / 100) }}
                    </li>
                  } @empty {
                    <li class="k-muted">{{ t().asCaptain.none }}</li>
                  }
                </ul>
                <p class="k-hint">
                  {{ t().asCaptain.hint }}
                </p>
              </sfl-card>
            </div>
          </sfl-section>
          <sfl-section
            *sflFeature="'FF_PUBLIC_PLAYER_CAPTAIN_H2_H'"
            flag="FF_PUBLIC_PLAYER_CAPTAIN_H2_H"
            [title]="t().asCaptain.rivals"
          >
            <!-- DUMMY (FF_PUBLIC_PLAYER_CAPTAIN_H2_H): needs the captains of every game and the draft order -->
            <div class="k-scroll">
              <table class="k-table">
                <caption class="k-visually-hidden">
                  {{ t().asCaptain.rivalsCaption }}
                </caption>
                <thead>
                  <tr>
                    <th>{{ t().captain }}</th>
                    <th class="r">{{ t().asCaptain.games }}</th>
                    <th class="r">{{ m().record.short }}</th>
                    <th class="r">+/−</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of madeUpRivals; track r.name) {
                    <tr>
                      <td>{{ r.name }}</td>
                      <td class="r">{{ r.games }}</td>
                      <td class="r">{{ r.record }}</td>
                      <td class="r">{{ r.diff }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </sfl-section>
        }
      }
      <ng-template #media>
        @if (photos().length) {
          <sfl-section
            *sflFeature="'FF_PUBLIC_PLAYER_MEDIA'"
            flag="FF_PUBLIC_PLAYER_MEDIA"
            [title]="t().media"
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
              {{ t().allMedia }}
            </a>
          </sfl-section>
        }
      </ng-template>
      <ng-template #style>
        <sfl-card
          *sflFeature="'FF_PUBLIC_PLAYER_RADAR'"
          flag="FF_PUBLIC_PLAYER_RADAR"
          [sub]="!summaryOn()"
          [title]="t().style"
        >
          @if (profileFailed()) {
            <ng-container [ngTemplateOutlet]="profileError" />
          } @else if (profileLoading()) {
            <sfl-state kind="loading" />
          } @else if (radar().length) {
            <sfl-radar [axes]="radar()" />
            <p class="k-hint">
              {{ t().styleHint }}
            </p>
          } @else {
            <p class="k-muted k-small">{{ t().nonePublished }}</p>
          }
        </sfl-card>
      </ng-template>
      <ng-template #teams>
        <sfl-card
          *sflFeature="'FF_PUBLIC_PLAYER_TEAMS'"
          flag="FF_PUBLIC_PLAYER_TEAMS"
          [sub]="!summaryOn()"
          [title]="t().teams"
        >
          @if (profileFailed()) {
            <ng-container [ngTemplateOutlet]="profileError" />
          } @else if (profileLoading()) {
            <sfl-state kind="loading" />
          } @else {
            @for (p of positions(); track p.role) {
              <div class="k-row k-between">
                <span>{{ p.name }}</span>
                <b class="k-num">{{ percent(p.pct / 100) }}</b>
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
                  <b class="k-num">&ngsp;{{ percent(c.pct / 100) }}</b>
                </span>
              </div>
            }
            <p class="k-hint">
              @if (positions().length) {
                {{ t().positionHint }}
              }
              {{ t().colorHint }}
            </p>
          }
        </sfl-card>
      </ng-template>
      <ng-template #profileError>
        <sfl-state
          kind="error"
          [title]="t().blockFailed"
          [text]="t().later"
        >
          <button
            sflBtn
            type="button"
            (click)="attempt.set(attempt() + 1)"
          >
            {{ t().again }}
          </button>
        </sfl-state>
      </ng-template>
    </div>
  `,
})
export class PlayerBoardPageComponent {
  private readonly store = inject(PlayersStatsStore);
  protected readonly t = PLAYER_PAGE_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly m = METRIC_TEXTS;
  protected readonly num = numberText;
  protected readonly percent = percentText;
  protected readonly madeUpRivals = MADE_UP_RIVALS;
  protected cellText(w: SaturdayCell): string {
    const t = this.t().cell;
    const points = this.l().points(w.points ?? 0);
    const said =
      w.state !== 'played' ? t[w.state] : w.win ? t.win(points) : points;
    return `${this.l().game(w.n)}: ${said}`;
  }
  readonly id = input('');
  private readonly mediaService = inject(MediaService);
  private readonly playersService = inject(PlayersService);
  private readonly features = inject(FeatureService);
  /** The look of S10.192: who he is and how he plays first, the rest quieter below. */
  protected readonly summaryOn = computed(() =>
    this.features.isOn('FF_PUBLIC_PLAYER_SUMMARY'),
  );
  private readonly chartsOn = computed(
    () => this.summaryOn() || this.features.isOn('FF_PUBLIC_PLAYER_CHARTS'),
  );
  /** The captain tab opens only when a block of it is on. */
  private readonly captainTabOn = computed(
    () =>
      this.features.isOn('FF_PUBLIC_PLAYER_CAPTAIN_TAB') ||
      this.features.isOn('FF_PUBLIC_PLAYER_CAPTAIN_H2_H'),
  );
  /** The photos of the player; loaded again when another player is opened. */
  protected readonly photos = toSignal(
    toObservable(
      computed(() =>
        this.features.isOn('FF_PUBLIC_PLAYER_MEDIA') ? this.id() : '',
      ),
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
  private readonly gameService = inject(GameService);
  /** The published friendly games of the league, read once: there are few of them (S10.228). */
  private readonly friendlyGames = toSignal(
    toObservable(
      computed(() => this.features.isOn('FF_PUBLIC_GAMES_FRIENDLY')),
    ).pipe(
      switchMap(on =>
        on
          ? this.gameService
              .find({ kind: 'friendly', status: EnumGameStatus.Published })
              .pipe(catchError(() => of([])))
          : of([]),
      ),
    ),
    { initialValue: [] },
  );
  /** His friendly games of the period shown, beside his numbers and never in them. */
  protected readonly friendly = computed(() =>
    friendlyOf(this.friendlyGames(), this.id(), this.key()),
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
    const ids = new Set(this.player()?.tagIds ?? []);
    return this.allTags().filter(tag => ids.has(tag.id));
  });
  protected readonly people = computed<MediaNames>(() =>
    playerLinks(this.store.playersEntities()),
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
  protected readonly tab = signal<'player' | 'captain'>('player');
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
      ? ['player', 'captain']
      : ['player'],
  );
  protected readonly keys = computed(() => {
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
  protected readonly nextSaturday = computed(() =>
    nextSaturdayText(new Date()),
  );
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
          { t: this.t().source.foot, v: m.totalGoalsByFoot },
          { t: this.t().source.head, v: m.totalGoalsByHead },
          { t: this.t().source.penalties, v: m.totalGoalsByPenalty },
          { t: this.t().source.assists, v: m.totalAssists },
          // The ancient system knows no own goals (GLOSSARY «Автогол»)
          ...(this.system() === 'Positional'
            ? [{ t: this.t().source.own, v: m.totalGoalsByOwn }]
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
      this.features.isOn('FF_PUBLIC_PLAYER_RIVALS') ||
      (this.chartsOn() &&
        (this.features.isOn('FF_PUBLIC_PLAYER_RADAR') ||
          this.features.isOn('FF_PUBLIC_PLAYER_TEAMS'))),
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
    [this.isCaptain() ? this.t().captain : '', this.positions()[0]?.name ?? '']
      .filter(Boolean)
      .join(' · '),
  );
  protected readonly facts = computed(() => {
    const p = this.player();
    const games = this.career()?.totalGames ?? 0;
    const seasons = p ? playedSeasons(p).length : 0;
    return [
      p?.number ? `№ ${p.number}` : '',
      seasons > 1
        ? this.t().inSeasons(this.l().games(games), seasons)
        : this.l().games(games),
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
    const t = this.t().facts;
    return m
      ? [
          { label: t.foot, value: m.totalGoalsByFoot },
          {
            label: t.head,
            note: t.double,
            value: m.totalGoalsByHead,
          },
          { label: t.penalties, value: m.totalGoalsByPenalty },
          { label: t.assists, value: m.totalAssists, metric: 'assists' },
          { label: t.own, value: m.totalGoalsByOwn, metric: 'ownGoals' },
        ]
      : [];
  });
  protected readonly withTeam = computed<Fact[]>(() => {
    const m = this.meta();
    if (!m) return [];
    const r = ratingOf(m, this.system());
    const o = outcomesOf(m, this.system());
    const t = this.t().facts;
    return [
      {
        label: t.difference,
        value: signed(r.plusMinus),
        metric: 'plusMinus',
      },
      {
        label: t.balance,
        note: t.record(o.won, o.draws, o.lost),
        value: signed(r.lastResult),
        metric: 'balance',
      },
      { label: t.streak, value: this.bestStreak() },
      {
        label: t.drafts,
        value: `${this.draft().first} / ${this.draft().second}`,
      },
    ];
  });
  protected readonly mvpFacts = computed<Fact[]>(() => [
    {
      label:
        this.key() === 'all'
          ? this.t().facts.inCareer
          : this.t().facts.inSeason,
      value: this.meta()?.totalMvp ?? 0,
      metric: 'mvp',
    },
    ...(this.key() === 'all'
      ? []
      : [
          {
            label: this.t().facts.inCareer,
            value: this.career()?.totalMvp ?? 0,
          },
        ]),
  ]);

  protected load() {
    this.store.load();
  }
}
