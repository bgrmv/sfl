import {
  PreferencesStore,
  openingSeason,
} from '@shared/store/preferences.store';
import { steadyLoading } from '@shared/ui/kit';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import type { TournamentEntrants } from '@sfl/schemas';
import { leagueActivity, seasonOf, tournamentGames } from '@sfl/domain';
import { GameService, type IGameDTO } from '@entities/game';
import {
  gamesToActivity,
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  captainRows,
  captainSides,
  lettersOf,
  pictureOf,
  signed,
  RatingCardComponent,
  isDeceased,
} from '@entities/player';
import {
  CaptainsNextComponent,
  nextDuel,
  tournamentView,
} from '@features/captains-next';
import type { SkippedWeek } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { percentText } from '@shared/i18n';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { dayText } from '@shared/lib/dates';
import { nextSaturday, nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import { namedField, TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { CAPTAINS_TEXTS } from '../i18n';
import { calendarView, type CalendarInput } from '../model/calendar-view';
import { CaptainsBracketComponent } from './captains-bracket';
import { CaptainsPairsComponent } from './captains-pairs';
import { CaptainsWinsComponent } from './captains-wins';

const NO_TOURNAMENT = { playerIds: [], calendar: [] };

/**
 * Captains. LIVE (FF_PUBLIC_CAPTAINS_RANKING): the captains of the league and their record as captain
 * (PlayersStatsStore). The captains tournament (FF_PUBLIC_CAPTAINS_TOURNAMENT, S10.136) from the games
 * of the season: the next pairs and the final series (`FF_PUBLIC_CAPTAINS_NEXT_DAY`), the table of
 * everyone against everyone (`FF_PUBLIC_CAPTAINS_MATRIX`), the view "Calendar" with the forecast (S10.137).
 */
@Component({
  selector: 'sfl-captains-board-page',
  imports: [
    CaptainsBracketComponent,
    CaptainsNextComponent,
    CaptainsPairsComponent,
    CaptainsWinsComponent,
    RatingCardComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [GameService, PlayersService, PlayersStatsStore],
  styles: `
    .cb-season {
      width: auto;
      min-height: 38px;
      padding-block: 4px;
    }
    /* The ranking beside the tournament (S10.190); without the flag the blocks go one by one */
    div:has(> .cb-column),
    .cb-column {
      display: contents;
    }
    .cb-two:has(> .cb-column) {
      display: grid;
      grid-template-columns: minmax(0, 11fr) minmax(0, 10fr);
      align-items: start;
      gap: var(--sfl-gap-lg);
    }
    .cb-two .cb-column {
      display: grid;
      gap: var(--sfl-gap-lg);
    }
    @media (max-width: 1000px) {
      .cb-two:has(> .cb-column) {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .cb-pairs {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      margin: 0;
      padding-left: var(--sfl-gap-lg);
    }
    .cb-pairs li[data-planned] b {
      color: var(--sfl-accent);
    }
    /* Four columns fit a phone without scrolling */
    .cb-calendar :is(th, td) {
      padding-inline: 6px;
    }
    .cb-calendar .won {
      color: var(--sfl-accent);
      font-weight: 700;
    }
    .cb-bracket {
      display: flex;
      gap: var(--sfl-gap-lg);
      overflow-x: auto;
    }
    .cb-round {
      display: flex;
      flex: 1 0 160px;
      flex-direction: column;
      justify-content: space-around;
      gap: var(--sfl-gap);
    }
    .cb-round h3 {
      margin: 0;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .cb-match {
      padding: 6px 10px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .cb-side {
      display: flex;
      gap: 8px;
    }
    .cb-side.won {
      color: var(--sfl-accent);
      font-weight: 700;
    }
    /* The matrix as the design CaptainsMatrix (S10.136): tiles, the fill by the lead */
    .cb-matrix-wrap {
      padding: 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .cb-matrix {
      width: 100%;
      min-width: 640px;
      border-collapse: separate;
      border-spacing: 4px;
      table-layout: fixed;
      font-size: var(--sfl-fs-sm);
    }
    .cb-matrix th {
      padding: 6px 4px;
      font-family: var(--sfl-font-head);
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      text-align: center;
    }
    .cb-matrix th[scope='row'] {
      padding: 6px 8px;
      text-align: left;
    }
    .cb-matrix th[scope='row'] a {
      color: inherit;
      text-decoration: none;
    }
    .cb-matrix th[scope='row'] a:hover {
      color: var(--sfl-link);
    }
    .cb-corner {
      width: 110px;
    }
    .cb-matrix td {
      height: 64px;
      box-sizing: border-box;
      border: 1px solid transparent;
      border-radius: var(--sfl-radius);
      text-align: center;
      vertical-align: middle;
      font-variant-numeric: tabular-nums;
    }
    .cb-rec {
      display: block;
      font-weight: 700;
      line-height: 1.2;
    }
    .cb-sub {
      display: block;
      font-size: var(--sfl-fs-xs);
      opacity: 0.85;
    }
    .cb-self {
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
    }
    .cb-none {
      color: var(--sfl-muted);
    }
    .cb-matrix td.cb-even {
      border-color: var(--sfl-border);
    }
    .cb-lead {
      background: color-mix(
        in srgb,
        var(--sfl-accent) calc((14% + 50% * var(--edge, 0))),
        transparent
      );
    }
    .cb-lead.cb-clear {
      /* Dark in both themes: the light theme mixes the accent into a middle tone (S11.11) */
      color: var(--sfl-on-fill);
    }
    .cb-matrix td.cb-trail {
      border: 2px solid var(--sfl-neg);
    }
  `,
  template: `
    <div class="k-page k-page--tight">
      <sfl-page-head
        [title]="t().title"
        [lead]="
          duelOn() ? t().lead(rows().length) : t().leadLong(rows().length)
        "
      >
        <a
          *sflPage="'/compare'"
          sflBtn
          variant="ghost"
          routerLink="/compare"
        >
          ⇄ {{ t().compare }}
        </a>
      </sfl-page-head>
      <div class="k-row">
        @if (duelOn()) {
          <select
            class="k-select cb-season"
            [attr.aria-label]="k().season"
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
            [label]="k().season"
            [options]="seasons()"
            [value]="season()"
            (changed)="pick(seasonKeyOf($event))"
          />
        }
        <sfl-system-switch [season]="key()" />
        <sfl-segmented
          [label]="t().view"
          [options]="views()"
          [labels]="t().views"
          [value]="view()"
          (changed)="pickedView.set($event)"
        />
      </div>

      @if (tournament(); as cup) {
        @if (
          cup.pairs.length || cup.champion || (staff() && cup.unknown.length)
        ) {
          <ng-container *sflFeature="'FF_PUBLIC_CAPTAINS_TOURNAMENT'">
            @if (duelOn()) {
              <sfl-captains-next
                *sflFeature="'FF_PUBLIC_CAPTAINS_NEXT_DAY'"
                [title]="
                  cup.pairs.length
                    ? t().next.title(nextDay())
                    : t().next.tournament
                "
                [stage]="
                  cup.stage === 'regular'
                    ? t().next.stage(cup.regularPlayed + 1, cup.regularGames)
                    : cup.stage === 'playoff'
                      ? t().next.playoff
                      : ''
                "
                [duel]="duel()"
              >
                @if (cup.champion) {
                  <p class="k-head">
                    <sfl-people-text
                      [text]="t().next.champion(cup.champion)"
                      [people]="[{ id: cup.championId, name: cup.champion }]"
                    />
                  </p>
                }
                @if (staff() && cup.unknown.length) {
                  <p
                    class="k-small"
                    role="status"
                  >
                    {{ t().next.unknown(cup.unknown.join(', ')) }}
                  </p>
                }
              </sfl-captains-next>
            } @else {
              <sfl-card
                *sflFeature="'FF_PUBLIC_CAPTAINS_NEXT_DAY'"
                flag="FF_PUBLIC_CAPTAINS_NEXT_DAY"
                tone="score"
                [title]="
                  cup.stage === 'regular'
                    ? t().next.regularTitle(
                        cup.regularPlayed + 1,
                        cup.regularGames
                      )
                    : cup.stage === 'playoff'
                      ? t().next.playoffTitle
                      : t().next.tournament
                "
              >
                @if (cup.champion) {
                  <p
                    class="k-head"
                    data-champion
                  >
                    <sfl-people-text
                      [text]="t().next.champion(cup.champion)"
                      [people]="[{ id: cup.championId, name: cup.champion }]"
                    />
                  </p>
                }
                @if (staff() && cup.unknown.length) {
                  <p
                    class="k-small"
                    role="status"
                  >
                    {{ t().next.unknown(cup.unknown.join(', ')) }}
                  </p>
                }
                @if (cup.pairs.length) {
                  <ol
                    class="cb-pairs"
                    [attr.aria-label]="t().next.pairs"
                  >
                    @for (p of cup.pairs; track $index) {
                      <li [attr.data-planned]="p.planned || p.calendar || null">
                        <b>
                          <sfl-person-name
                            [of]="p.firstId"
                            [text]="p.first"
                          />
                        </b>
                        &ngsp;
                        <span class="k-muted">{{ m().firstDraft.short }}</span>
                        {{ t().next.versus }}
                        <b>
                          <sfl-person-name
                            [of]="p.secondId"
                            [text]="p.second"
                          />
                        </b>
                        &ngsp;
                        <span class="k-muted">{{ m().secondDraft.short }}</span>
                        <div class="k-small k-muted">{{ p.reason }}</div>
                      </li>
                    }
                  </ol>
                  <p class="k-hint">
                    {{ t().next.pairsHint }}
                  </p>
                }
              </sfl-card>
            }
          </ng-container>
        }
      }

      @if (view() === 'calendar') {
        <sfl-card
          *sflFeature="'FF_PUBLIC_CAPTAINS_TOURNAMENT'"
          flag="FF_PUBLIC_CAPTAINS_TOURNAMENT"
          [title]="t().calendar.title(season())"
        >
          @if (key() === 'all') {
            <sfl-state
              [title]="t().oneSeason"
              [text]="t().oneSeasonText"
            />
          } @else if (seasonGames()?.failed) {
            <sfl-state
              kind="error"
              [title]="t().calendar.failed"
              [text]="t().calendar.failedText"
            />
          } @else if (calendar(); as c) {
            @if (c.ahead.length) {
              <p data-approximate>
                <b>{{ t().calendar.approximate }}</b>
                {{ t().calendar.approximateText }}
              </p>
            }
            @if (c.skipped.length) {
              <p
                class="k-small"
                data-skipped
              >
                {{ t().calendar.skipped(c.skipped.join(', ')) }}
              </p>
            }
            @if (c.saturdays; as s) {
              @if (s.needed) {
                <p
                  class="k-small"
                  data-saturdays
                >
                  {{ t().calendar.left(s.left, s.needed, c.playoffLeft > 0) }}
                  @if (s.short) {
                    {{ t().calendar.short(s.short) }}
                  }
                </p>
              }
            }
            @if (!c.played.length && !c.ahead.length) {
              <sfl-state
                [title]="t().nobody"
                [text]="t().nobodyText"
              />
            } @else {
              <div class="k-scroll">
                <table class="k-table cb-calendar">
                  <caption class="k-visually-hidden">
                    {{ t().calendar.caption }}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        <span aria-hidden="true">#</span>
                        <span class="k-visually-hidden">
                          {{ t().calendar.game }}
                        </span>
                      </th>
                      <th scope="col">{{ m().firstDraft.short }}</th>
                      <th scope="col">{{ m().secondDraft.short }}</th>
                      <th scope="col">{{ t().calendar.result }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (g of c.played; track g.game) {
                      <tr data-played>
                        <td>{{ g.label }}</td>
                        <td [class.won]="g.winner === 'first'">
                          <sfl-person-name
                            [of]="g.firstId"
                            [text]="g.first"
                          />
                        </td>
                        <td [class.won]="g.winner === 'second'">
                          <sfl-person-name
                            [of]="g.secondId"
                            [text]="g.second"
                          />
                        </td>
                        <td>
                          <a
                            [routerLink]="
                              ['/games/details', key(), g.game] | sflPage
                            "
                            [attr.aria-label]="
                              g.first + ' ' + g.score + ' ' + g.second
                            "
                          >
                            {{ g.score }}
                          </a>
                        </td>
                      </tr>
                    }
                    @for (g of c.ahead; track g.order) {
                      <tr data-ahead>
                        <td>{{ g.order }}</td>
                        <td>
                          <sfl-person-name
                            [of]="g.firstId"
                            [text]="g.first"
                          />
                        </td>
                        <td>
                          <sfl-person-name
                            [of]="g.secondId"
                            [text]="g.second"
                          />
                        </td>
                        <td class="k-muted">
                          {{
                            g.late
                              ? t().calendar.late
                              : g.planned
                                ? t().calendar.planned
                                : t().calendar.forecast
                          }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (c.ahead.length && c.playoffLeft) {
                <p class="k-small">
                  {{ t().calendar.thenPlayoff(c.playoffLeft) }}
                </p>
              }
              @if (c.ahead.length) {
                <p class="k-hint">
                  {{ t().calendar.hint }}
                </p>
              }
            }
          } @else {
            <sfl-state
              kind="loading"
              [title]="t().loadingGames"
              [rows]="8"
            />
          }
        </sfl-card>
      } @else {
        <div [class.cb-two]="duelOn() && view() === 'cards'">
          @if (duelOn() || rankingOn()) {
            <sfl-card
              flag="FF_PUBLIC_CAPTAINS_RANKING"
              [title]="
                duelOn()
                  ? t().ranking.title(season())
                  : t().ranking.titleLong(season())
              "
            >
              @if (!duelOn()) {
                @if (view() === 'cards') {
                  <sfl-sort-select [query]="tq" />
                }
                <sfl-filter-bar [query]="tq" />
              } @else if (view() === 'table') {
                <sfl-ready-filters [query]="tq" />
              }
              @if (loading()) {
                <sfl-state
                  kind="loading"
                  [title]="t().ranking.loading"
                  [rows]="8"
                  [columns]="view() === 'cards' ? [] : skeletonColumns()"
                />
              } @else if (!rows().length) {
                @if (tq.filters().length) {
                  <sfl-state
                    icon="search"
                    [title]="t().ranking.noMatch"
                    [text]="t().ranking.noMatchText"
                  >
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      (click)="tq.clear()"
                    >
                      {{ t().ranking.clear }}
                    </button>
                  </sfl-state>
                } @else {
                  <sfl-state
                    [title]="t().ranking.none"
                    [text]="t().ranking.noneText(nextSaturday())"
                  >
                    <a
                      *sflPage="'/games'"
                      sflBtn
                      size="sm"
                      routerLink="/games"
                    >
                      {{ t().ranking.allGames }}
                    </a>
                  </sfl-state>
                }
              } @else if (duelOn() && view() === 'cards') {
                <sfl-captains-wins [rows]="all()" />
              } @else if (view() === 'cards') {
                <div class="k-grid">
                  @for (r of rows(); track r.id) {
                    <sfl-rating-card
                      [playerId]="r.id"
                      [name]="r.name"
                      [letters]="r.ini"
                      [value]="percent(r.rate / 100)"
                    >
                      <sfl-badge
                        card-badge
                        tone="accent"
                      >
                        C
                      </sfl-badge>
                      <div class="k-small k-muted">
                        {{ r.no ? '№ ' + r.no + ' · ' : ''
                        }}{{ t().ranking.ledShort(r.games) }}
                      </div>
                      <div class="k-row">
                        <b>{{ r.w }} {{ m().won.short }}</b>
                        <b>{{ r.d }} {{ m().draw.short }}</b>
                        <b>{{ r.l }} {{ m().lost.short }}</b>
                      </div>
                      <div class="k-small">
                        @if (r.pm !== null) {
                          {{
                            t().ranking.drafts(r.first, r.second, signed(r.pm))
                          }}
                          ·
                        }
                        {{ t().ranking.streak(r.streak) }}
                      </div>
                      <sfl-form-dots
                        [form]="r.form"
                        [injured]="r.formInjured"
                      />
                    </sfl-rating-card>
                  }
                </div>
              } @else {
                <div class="k-scroll">
                  <table class="k-table">
                    <caption class="k-visually-hidden">
                      {{ t().ranking.caption }}
                    </caption>
                    <thead>
                      <tr>
                        <th
                          sflSortKey="rank"
                          [query]="tq"
                        >
                          #
                          <sfl-metric-hint metric="place" />
                        </th>
                        <th
                          sflSortKey="name"
                          [query]="tq"
                        >
                          {{ t().ranking.captain }}
                        </th>
                        <th
                          sflSortKey="games"
                          [query]="tq"
                          class="r"
                        >
                          {{ t().fields.games }}
                          <sfl-metric-hint metric="games" />
                        </th>
                        <th
                          sflSortKey="w"
                          [query]="tq"
                          class="r"
                        >
                          {{ m().won.short }}
                          <sfl-metric-hint metric="won" />
                        </th>
                        <th
                          sflSortKey="d"
                          [query]="tq"
                          class="r"
                        >
                          {{ m().draw.short }}
                          <sfl-metric-hint metric="draw" />
                        </th>
                        <th
                          sflSortKey="l"
                          [query]="tq"
                          class="r"
                        >
                          {{ m().lost.short }}
                          <sfl-metric-hint metric="lost" />
                        </th>
                        <th
                          sflSortKey="rate"
                          [query]="tq"
                          class="r"
                        >
                          {{ t().ranking.winRate }}
                          <sfl-metric-hint metric="captainRecord" />
                        </th>
                        <th
                          sflSortKey="first"
                          [query]="tq"
                          class="r"
                        >
                          {{ m().firstDraft.short }}
                          <sfl-metric-hint metric="firstDraft" />
                        </th>
                        <th
                          sflSortKey="second"
                          [query]="tq"
                          class="r"
                        >
                          {{ m().secondDraft.short }}
                          <sfl-metric-hint metric="secondDraft" />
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
                          sflSortKey="streak"
                          [query]="tq"
                          class="r"
                        >
                          {{ t().ranking.bestStreak }}
                          <sfl-metric-hint metric="streak" />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (r of rows(); track r.id; let i = $index) {
                        <tr>
                          <td>{{ r.rank }}</td>
                          <td>
                            <a [routerLink]="['/players', r.id] | sflPage">
                              <sfl-person-name
                                [of]="r.id"
                                [text]="r.name"
                              />
                            </a>
                            &ngsp;
                            @if (r.deceased) {
                              <sfl-memorial-ribbon />
                            }
                          </td>
                          <td class="r">{{ r.games }}</td>
                          <td class="r">{{ r.w }}</td>
                          <td class="r">{{ r.d }}</td>
                          <td class="r">{{ r.l }}</td>
                          <td class="r">
                            <b>{{ percent(r.rate / 100) }}</b>
                          </td>
                          <td class="r">{{ r.first ?? '–' }}</td>
                          <td class="r">{{ r.second ?? '–' }}</td>
                          <td class="r">
                            {{ r.pm === null ? '–' : signed(r.pm) }}
                          </td>
                          <td class="r">{{ r.streak }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
              <p class="k-hint">
                {{ t().ranking.hint }}
              </p>
            </sfl-card>
          }
          <div class="cb-column">
            <ng-container *sflFeature="'FF_PUBLIC_CAPTAINS_TOURNAMENT'">
              <sfl-card
                *sflFeature="'FF_PUBLIC_CAPTAINS_MATRIX'"
                flag="FF_PUBLIC_CAPTAINS_MATRIX"
                [title]="t().pairs.title(season())"
              >
                @if (key() === 'all') {
                  <sfl-state
                    [title]="t().oneSeason"
                    [text]="t().oneSeasonText"
                  >
                    @if (lastSeason(); as last) {
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        {{ t().show(label(last)) }}
                      </button>
                    }
                  </sfl-state>
                } @else if (!tournament()) {
                  <sfl-state
                    kind="loading"
                    [title]="t().loadingGames"
                    [rows]="6"
                  />
                } @else if (tournament(); as cup) {
                  @if (!cup.rows.length) {
                    <sfl-state
                      [title]="t().nobody"
                      [text]="t().nobodyText"
                    />
                  } @else {
                    <p class="k-small">
                      {{
                        t().pairs.met(cup.closed, cup.total, cup.regularGames)
                      }}
                      @if (cup.entrants) {
                        {{ t().pairs.entrants(cup.entrants, cup.playoffSize) }}
                      }
                    </p>
                    @if (duelOn()) {
                      <sfl-captains-pairs
                        [rows]="cup.rows"
                        [met]="cup.met"
                      />
                    } @else {
                      <div class="k-scroll cb-matrix-wrap">
                        <table class="cb-matrix">
                          <caption class="k-visually-hidden">
                            {{ t().pairs.captionAll }}
                          </caption>
                          <thead>
                            <tr>
                              <th
                                scope="col"
                                class="cb-corner"
                              >
                                <span class="k-visually-hidden">
                                  {{ t().ranking.captain }}
                                </span>
                              </th>
                              @for (c of cup.rows; track c.id) {
                                <th scope="col">
                                  <sfl-person-name
                                    [of]="c.id"
                                    [text]="c.name"
                                  />
                                </th>
                              }
                            </tr>
                          </thead>
                          <tbody>
                            @for (r of cup.rows; track r.id) {
                              <tr>
                                <th scope="row">
                                  <a
                                    [routerLink]="['/players', r.id] | sflPage"
                                  >
                                    <sfl-person-name
                                      [of]="r.id"
                                      [text]="r.name"
                                    />
                                  </a>
                                  &ngsp;
                                  @if (r.deceased) {
                                    <sfl-memorial-ribbon />
                                  }
                                </th>
                                @for (c of r.cells; track $index) {
                                  <td
                                    [class]="'cb-' + c.tone"
                                    [class.cb-clear]="c.edge > 0.5"
                                    [style.--edge]="c.edge"
                                    [attr.aria-label]="c.label"
                                    [attr.data-tone]="c.tone"
                                  >
                                    <span
                                      class="cb-rec"
                                      aria-hidden="true"
                                    >
                                      {{ c.text }}
                                    </span>
                                    @if (c.sub) {
                                      <span
                                        class="cb-sub"
                                        aria-hidden="true"
                                      >
                                        {{ c.sub }}
                                      </span>
                                    }
                                  </td>
                                }
                              </tr>
                            }
                          </tbody>
                        </table>
                      </div>
                    }
                  }
                  @if (!duelOn()) {
                    <p class="k-hint">
                      {{ t().pairs.hintAll }}
                    </p>
                  }
                }
              </sfl-card>
              @if (tournament(); as cup) {
                @if (cup.bracket.length) {
                  <sfl-card
                    [title]="
                      cup.stage === 'regular'
                        ? t().playoff.today
                        : t().playoff.title
                    "
                  >
                    @if (duelOn()) {
                      <sfl-captains-bracket
                        [rounds]="cup.bracket"
                        [champion]="cup.champion"
                        [championId]="cup.championId"
                      />
                    } @else {
                      <div class="cb-bracket">
                        @for (r of cup.bracket; track r.name) {
                          <section
                            class="cb-round"
                            [attr.aria-label]="r.name"
                          >
                            <h3 class="k-small k-muted">{{ r.name }}</h3>
                            @for (match of r.matches; track $index) {
                              <div
                                class="cb-match"
                                [attr.data-game]="match.game"
                              >
                                @for (
                                  side of [match.a, match.b];
                                  track $index
                                ) {
                                  <div
                                    class="cb-side"
                                    [class.won]="side.won"
                                  >
                                    <span class="k-muted">
                                      {{ side.seed ?? '' }}
                                    </span>
                                    <span>
                                      <sfl-person-name
                                        [of]="side.id"
                                        [text]="
                                          side.name ?? t().playoff.undecided
                                        "
                                      />
                                    </span>
                                  </div>
                                }
                                @if (match.score) {
                                  <div class="k-small k-muted">
                                    {{ l().game(match.game ?? '') }} ·
                                    {{ match.score }}
                                  </div>
                                }
                              </div>
                            }
                          </section>
                        }
                      </div>
                    }
                    <p class="k-hint">
                      {{ t().playoff.hint }}
                    </p>
                  </sfl-card>
                }
              }
            </ng-container>
          </div>
        </div>
      }
    </div>
  `,
})
export class CaptainsBoardPageComponent {
  private readonly store = inject(PlayersStatsStore);
  protected readonly t = CAPTAINS_TEXTS;
  protected readonly m = METRIC_TEXTS;
  protected readonly k = KIT_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly percent = percentText;
  protected readonly signed = signed;
  /** The names the calendar does not know are a note for the organizers only (S10.165). */
  protected readonly staff = inject(AuthService).isModerator;
  protected readonly seasonKeyOf = seasonKeyOf;
  protected readonly loading = steadyLoading(this.store.loading);
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = computed(() => {
    const [m, words] = [METRIC_TEXTS(), CAPTAINS_TEXTS().ranking];
    return [
      '#:short',
      `${words.captain}:person`,
      `${CAPTAINS_TEXTS().fields.games}:num`,
      `${m.won.short}:num`,
      `${m.draw.short}:num`,
      `${m.lost.short}:num`,
      `${words.winRate}:num`,
      `${m.firstDraft.short}:num`,
      `${m.secondDraft.short}:num`,
      '+/−:num',
      `${words.bestStreak}:num`,
    ];
  });
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );
  /** The calendar is a view of the page, not a taste of cards or tables: it is not remembered. */
  protected readonly views = computed(() =>
    this.tournamentOn() ? ['cards', 'table', 'calendar'] : ['cards', 'table'],
  );
  private readonly preferences = inject(PreferencesStore);
  protected readonly pickedView = signal<string | null>(null);
  protected readonly view = computed(
    () => this.pickedView() ?? this.preferences.view('cards'),
  );
  protected readonly picked = signal<string | null>(null);

  private readonly keys = computed(() => [
    ...allSeasons(this.store.captains()),
    'all',
  ]);
  protected readonly seasons = computed(() => this.keys().map(seasonLabel));
  protected readonly key = computed(
    () =>
      this.picked() ?? openingSeason(this.preferences.current(), this.keys()),
  );
  protected pick(key: string) {
    this.picked.set(key);
    this.preferences.opened(key);
  }
  protected readonly label = seasonLabel;
  /** The season an all-time view offers for what is kept by season (S10.167). */
  protected readonly lastSeason = computed(
    () => this.keys().find(k => k !== 'all') ?? null,
  );
  protected readonly nextSaturday = computed(() =>
    nextSaturdayText(new Date()),
  );
  protected readonly nextDay = computed(() =>
    dayText(nextSaturday(new Date())),
  );
  protected readonly season = computed(() => seasonLabel(this.key()));

  protected readonly tq = new TableQuery([
    namedField('name', 'text', () => CAPTAINS_TEXTS().ranking.captain),
    namedField('games', 'number', () => CAPTAINS_TEXTS().fields.games),
    namedField('w', 'number', () => CAPTAINS_TEXTS().fields.wins),
    namedField('d', 'number', () => CAPTAINS_TEXTS().fields.draws),
    namedField('l', 'number', () => CAPTAINS_TEXTS().fields.losses),
    namedField('rate', 'number', () => CAPTAINS_TEXTS().fields.winRate),
    namedField('first', 'number', () => CAPTAINS_TEXTS().fields.first),
    namedField('second', 'number', () => CAPTAINS_TEXTS().fields.second),
    { key: 'pm', label: '+/−', type: 'number' },
    namedField('streak', 'number', () => CAPTAINS_TEXTS().ranking.bestStreak),
  ]);

  /** The published games of the season shown; null: all time, or still loading. */
  private readonly ledGames = computed(() => {
    const s = this.seasonGames();
    return s && String(s.season) === this.key()
      ? tournamentGames(s.games)
      : null;
  });
  protected readonly all = computed(() => {
    const games = this.ledGames();
    return captainRows(this.store.captains(), this.key(), this.system()).map(
      ({ player, ...row }) => {
        const sides = games && captainSides(games, row.id);
        return {
          ...row,
          deceased: isDeceased(player),
          ini: lettersOf(player),
          avatar: pictureOf(player),
          // By the games of the season; all time has none here
          first: sides?.first ?? null,
          second: sides?.second ?? null,
          pm: sides?.plusMinus ?? null,
        };
      },
    );
  });

  protected readonly rows = computed(() => this.tq.apply(this.all()));

  // ---- the captains tournament of the season (S10.136)
  private readonly gameApi = inject(GameService);
  private readonly playersApi = inject(PlayersService);
  private readonly features = inject(FeatureService);
  private readonly tournamentOn = computed(() =>
    this.features.isOn('FF_PUBLIC_CAPTAINS_TOURNAMENT'),
  );
  /** The duel, the bars and each pair once (S10.190); off: the former page. */
  protected readonly duelOn = computed(() =>
    this.features.isOn('FF_PUBLIC_CAPTAINS_DUEL'),
  );
  protected readonly rankingOn = computed(() =>
    this.features.isOn('FF_PUBLIC_CAPTAINS_RANKING'),
  );
  private readonly today = new Date();
  private readonly currentSeason = seasonOf(this.today);
  /** The games of the season shown; the season before it too while it goes on (recent captains). */
  protected readonly seasonGames = signal<{
    season: number;
    games: IGameDTO[];
    before: IGameDTO[];
    /** Who plays the tournament (S10.138); none marked: every captain. */
    entrants: Omit<TournamentEntrants, 'season'>;
    /** The weeks without a game (S10.32); null: the list did not load. */
    skipped: SkippedWeek[] | null;
    failed?: boolean;
  } | null>(null);
  private readonly input = computed((): CalendarInput | null => {
    const s = this.seasonGames();
    if (!s || String(s.season) !== this.key()) return null;
    const current = s.season === this.currentSeason;
    const recent = current
      ? leagueActivity(gamesToActivity([...s.before, ...s.games]), this.today)
          .recentCaptains
      : [];
    return {
      season: s.season,
      skipped: s.skipped,
      games: s.games,
      recentCaptains: recent,
      players: this.store.playersEntities(),
      current,
      calendar: s.entrants.calendar,
      unknown: s.entrants.unknown,
      entrants: s.entrants.playerIds,
    };
  });
  protected readonly tournament = computed(() => {
    const input = this.input();
    return input && tournamentView(input);
  });
  protected readonly duel = computed(() => {
    const numbers = new Map(
      this.store.playersEntities().map(p => [p.id, p.number ?? null]),
    );
    const cup = this.tournament();
    return (
      cup &&
      nextDuel(cup.pairs, cup.met, this.all(), id => numbers.get(id) ?? null)
    );
  });
  /** Read by the view "Calendar" only: the forecast of a whole season is not free. */
  protected readonly calendar = computed(() => {
    const input = this.input();
    return input && calendarView(input);
  });

  constructor() {
    effect(onCleanup => {
      const season = Number(this.key());
      if (
        !(this.tournamentOn() || this.rankingOn() || this.duelOn()) ||
        !Number.isInteger(season)
      )
        return;
      const find = (y: number) => this.gameApi.find({ season: y });
      const sub = forkJoin([
        find(season),
        season === this.currentSeason ? find(season - 1) : of([]),
        this.playersApi
          .tournamentEntrants(season)
          .pipe(catchError(() => of(NO_TOURNAMENT))),
        this.gameApi.skipped(season).pipe(catchError(() => of(null))),
      ]).subscribe({
        next: ([games, before, entrants, skipped]) =>
          this.seasonGames.set({ season, games, before, entrants, skipped }),
        error: () =>
          this.seasonGames.set({
            season,
            games: [],
            before: [],
            entrants: NO_TOURNAMENT,
            skipped: null,
            failed: true,
          }),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
