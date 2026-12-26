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
  captainForm,
  captainRecord,
  captainSides,
  lettersOf,
  pictureOf,
  seasonMetadata,
  signed,
  RatingCardComponent,
  isDeceased,
} from '@entities/player';
import type { SkippedWeek } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { dayText } from '@shared/lib/dates';
import { nextSaturday, nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { calendarView, type CalendarInput } from '../model/calendar-view';
import { nextDuel } from '../model/next-duel';
import { tournamentView } from '../model/tournament-view';
import { CaptainsBracketComponent } from './captains-bracket';
import { CaptainsNextComponent } from './captains-next';
import { CaptainsPairsComponent } from './captains-pairs';
import { CaptainsWinsComponent } from './captains-wins';

const NO_TOURNAMENT = { playerIds: [], calendar: [] };

/**
 * Captains. LIVE (FF_CAPTAINS_RANKING): the captains of the league and their record as captain
 * (PlayersStatsStore). The captains tournament (FF_CAPTAINS_TOURNAMENT, S10.136) from the games
 * of the season: the next pairs and the final series (`FF_CAPTAINS_NEXT_DAY`), the table of
 * everyone against everyone (`FF_CAPTAINS_MATRIX`), the view "Calendar" with the forecast (S10.137).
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
        title="Captains"
        [lead]="
          rows().length +
          (duelOn()
            ? ' captains led a team · only published games count'
            : ' captains · a captain picks the team in the draft and leads it · only published games count')
        "
      >
        <a
          *sflPage="'/compare'"
          sflBtn
          variant="ghost"
          routerLink="/compare"
        >
          ⇄ Compare
        </a>
      </sfl-page-head>
      <div class="k-row">
        @if (duelOn()) {
          <select
            class="k-select cb-season"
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
        <sfl-segmented
          label="View"
          [options]="views()"
          [value]="view()"
          (changed)="pickedView.set($event)"
        />
      </div>

      @if (tournament(); as t) {
        @if (t.pairs.length || t.champion || (staff() && t.unknown.length)) {
          <ng-container *sflFeature="'FF_CAPTAINS_TOURNAMENT'">
            @if (duelOn()) {
              <sfl-captains-next
                *sflFeature="'FF_CAPTAINS_NEXT_DAY'"
                [title]="
                  t.pairs.length
                    ? 'Next Saturday · ' + nextDay
                    : 'Captains tournament'
                "
                [stage]="
                  t.stage === 'regular'
                    ? 'Game ' +
                      (t.regularPlayed + 1) +
                      ' of ' +
                      t.regularGames +
                      ' of the regular stage'
                    : t.stage === 'playoff'
                      ? 'Play-off'
                      : ''
                "
                [duel]="duel()"
              >
                @if (t.champion) {
                  <p class="k-head">
                    {{ t.champion }} wins the captains tournament
                  </p>
                }
                @if (staff() && t.unknown.length) {
                  <p
                    class="k-small"
                    role="status"
                  >
                    Names of the calendar that match no player:
                    {{ t.unknown.join(', ') }}. Their games are not suggested.
                  </p>
                }
              </sfl-captains-next>
            } @else {
              <sfl-card
                *sflFeature="'FF_CAPTAINS_NEXT_DAY'"
                flag="FF_CAPTAINS_NEXT_DAY"
                tone="score"
                [title]="
                  t.stage === 'regular'
                    ? 'Next Saturday · regular stage, game ' +
                      (t.regularPlayed + 1) +
                      ' of ' +
                      t.regularGames
                    : t.stage === 'playoff'
                      ? 'Next Saturday · play-off'
                      : 'Captains tournament'
                "
              >
                @if (t.champion) {
                  <p
                    class="k-head"
                    data-champion
                  >
                    {{ t.champion }} wins the captains tournament
                  </p>
                }
                @if (staff() && t.unknown.length) {
                  <p
                    class="k-small"
                    role="status"
                  >
                    Names of the calendar that match no player:
                    {{ t.unknown.join(', ') }}. Their games are not suggested.
                  </p>
                }
                @if (t.pairs.length) {
                  <ol
                    class="cb-pairs"
                    aria-label="Suggested captains of the next Saturday"
                  >
                    @for (p of t.pairs; track $index) {
                      <li [attr.data-planned]="p.planned || p.calendar || null">
                        <b>{{ p.first }}</b>
                        <span class="k-muted">1st draft</span>
                        vs
                        <b>{{ p.second }}</b>
                        <span class="k-muted">2nd draft</span>
                        <div class="k-small k-muted">{{ p.reason }}</div>
                      </li>
                    }
                  </ol>
                  <p class="k-hint">
                    The pairs of the calendar go first, in its order; the drafts
                    are chosen so that as few captains as possible play the same
                    draft twice in a row. The organizer picks one in the match
                    wizard, where the captains who did not come are left out.
                  </p>
                }
              </sfl-card>
            }
          </ng-container>
        }
      }

      @if (view() === 'Calendar') {
        <sfl-card
          *sflFeature="'FF_CAPTAINS_TOURNAMENT'"
          flag="FF_CAPTAINS_TOURNAMENT"
          [title]="'Calendar of the tournament, ' + season()"
        >
          @if (key() === 'all') {
            <sfl-state
              title="One season at a time"
              text="Pick a season to see who met whom as captains."
            />
          } @else if (seasonGames()?.failed) {
            <sfl-state
              kind="error"
              title="The games did not load"
              text="The calendar is made from the games. Try again in a minute."
            />
          } @else if (calendar(); as c) {
            @if (c.ahead.length) {
              <p data-approximate>
                <b>Approximate, it changes every week.</b>
                The games to come are a forecast from the games played, not a
                schedule: they have an order, not a date. A skipped week or
                another pair moves the queue.
              </p>
            }
            @if (c.skipped.length) {
              <p
                class="k-small"
                data-skipped
              >
                No game on {{ c.skipped.join(', ') }}.
              </p>
            }
            @if (c.saturdays; as s) {
              @if (s.needed) {
                <p
                  class="k-small"
                  data-saturdays
                >
                  {{
                    'Saturdays left in the season: ' +
                      s.left +
                      '. Games left in the tournament: ' +
                      s.needed +
                      (c.playoffLeft ? ', the play-off included.' : '.')
                  }}
                  @if (s.short) {
                    Not enough Saturdays for {{ s.short }}
                    {{ s.short === 1 ? 'game' : 'games' }}.
                  }
                </p>
              }
            }
            @if (!c.played.length && !c.ahead.length) {
              <sfl-state
                title="No captains"
                text="Nobody captained a published game in this season."
              />
            } @else {
              <div class="k-scroll">
                <table class="k-table cb-calendar">
                  <caption class="k-visually-hidden">
                    Games of the captains tournament in order: the played ones
                    with the result, then the forecast
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">
                        <span aria-hidden="true">#</span>
                        <span class="k-visually-hidden">Game</span>
                      </th>
                      <th scope="col">1st draft</th>
                      <th scope="col">2nd draft</th>
                      <th scope="col">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (g of c.played; track g.game) {
                      <tr data-played>
                        <td>{{ g.label }}</td>
                        <td [class.won]="g.winner === 'first'">
                          {{ g.first }}
                        </td>
                        <td [class.won]="g.winner === 'second'">
                          {{ g.second }}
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
                        <td>{{ g.first }}</td>
                        <td>{{ g.second }}</td>
                        <td class="k-muted">
                          {{
                            g.late
                              ? 'may not fit'
                              : g.planned
                                ? 'calendar'
                                : 'forecast'
                          }}
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (c.ahead.length && c.playoffLeft) {
                <p class="k-small">
                  Then the play-off, games: {{ c.playoffLeft }}. Its pairs
                  depend on the places after the regular stage.
                </p>
              }
              @if (c.ahead.length) {
                <p class="k-hint">
                  Calendar: the pair is in the calendar of the organizer.
                  Forecast: the captains who met the least. May not fit: there
                  are fewer Saturdays than games.
                </p>
              }
            }
          } @else {
            <sfl-state
              kind="loading"
              title="Loading games…"
              [rows]="8"
            />
          }
        </sfl-card>
      } @else {
        <div [class.cb-two]="duelOn() && view() === 'Cards'">
          @if (duelOn() || rankingOn()) {
            <sfl-card
              flag="FF_CAPTAINS_RANKING"
              [title]="
                (duelOn()
                  ? 'Who wins more, '
                  : 'Captains ranking by win rate, ') + season()
              "
            >
              @if (!duelOn()) {
                @if (view() === 'Cards') {
                  <sfl-sort-select [query]="tq" />
                }
                <sfl-filter-bar [query]="tq" />
              } @else if (view() === 'Table') {
                <sfl-ready-filters [query]="tq" />
              }
              @if (loading()) {
                <sfl-state
                  kind="loading"
                  title="Loading captains…"
                  [rows]="8"
                  [columns]="view() === 'Cards' ? [] : skeletonColumns"
                />
              } @else if (!rows().length) {
                @if (tq.filters().length) {
                  <sfl-state
                    icon="search"
                    title="No captains match"
                    text="No captain of this season fits the filters."
                  >
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      (click)="tq.clear()"
                    >
                      Clear filters
                    </button>
                  </sfl-state>
                } @else {
                  <sfl-state
                    title="No captains yet"
                    [text]="
                      'Captains appear here after the first published game. ' +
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
                }
              } @else if (duelOn() && view() === 'Cards') {
                <sfl-captains-wins [rows]="all()" />
              } @else if (view() === 'Cards') {
                <div class="k-grid">
                  @for (r of rows(); track r.id) {
                    <sfl-rating-card
                      [playerId]="r.id"
                      [name]="r.name"
                      [letters]="r.ini"
                      [value]="r.rate + '%'"
                    >
                      <sfl-badge
                        card-badge
                        tone="accent"
                      >
                        C
                      </sfl-badge>
                      <div class="k-small k-muted">
                        {{ r.no ? '№ ' + r.no + ' · ' : '' }}win rate ·
                        {{ r.games }} games as captain
                      </div>
                      <div class="k-row">
                        <b>{{ r.w }} W</b>
                        <b>{{ r.d }} D</b>
                        <b>{{ r.l }} L</b>
                      </div>
                      <div class="k-small">
                        @if (r.pm !== null) {
                          1st draft {{ r.first }} · 2nd draft {{ r.second }} ·
                          +/− {{ signed(r.pm) }} ·
                        }
                        Best streak {{ r.streak }}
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
                      Captains ranking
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
                          Captain
                        </th>
                        <th
                          sflSortKey="games"
                          [query]="tq"
                          class="r"
                        >
                          Games
                          <sfl-metric-hint metric="games" />
                        </th>
                        <th
                          sflSortKey="w"
                          [query]="tq"
                          class="r"
                        >
                          W
                          <sfl-metric-hint metric="won" />
                        </th>
                        <th
                          sflSortKey="d"
                          [query]="tq"
                          class="r"
                        >
                          D
                          <sfl-metric-hint metric="draw" />
                        </th>
                        <th
                          sflSortKey="l"
                          [query]="tq"
                          class="r"
                        >
                          L
                          <sfl-metric-hint metric="lost" />
                        </th>
                        <th
                          sflSortKey="rate"
                          [query]="tq"
                          class="r"
                        >
                          Win rate
                          <sfl-metric-hint metric="captainRecord" />
                        </th>
                        <th
                          sflSortKey="first"
                          [query]="tq"
                          class="r"
                        >
                          1st draft
                          <sfl-metric-hint metric="firstDraft" />
                        </th>
                        <th
                          sflSortKey="second"
                          [query]="tq"
                          class="r"
                        >
                          2nd draft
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
                          Best streak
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
                              {{ r.name }}
                            </a>
                            @if (r.deceased) {
                              <sfl-memorial-ribbon />
                            }
                          </td>
                          <td class="r">{{ r.games }}</td>
                          <td class="r">{{ r.w }}</td>
                          <td class="r">{{ r.d }}</td>
                          <td class="r">{{ r.l }}</td>
                          <td class="r">
                            <b>{{ r.rate }}%</b>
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
                Win rate = wins divided by the games the captain led. Captains
                with fewer than 5 games are listed after the rest. Every number
                is of the games the captain led; the drafts and +/− are kept by
                season.
              </p>
            </sfl-card>
          }
          <div class="cb-column">
            <ng-container *sflFeature="'FF_CAPTAINS_TOURNAMENT'">
              <sfl-card
                *sflFeature="'FF_CAPTAINS_MATRIX'"
                flag="FF_CAPTAINS_MATRIX"
                [title]="'Head to head, ' + season()"
              >
                @if (key() === 'all') {
                  <sfl-state
                    title="One season at a time"
                    text="Pick a season to see who met whom as captains."
                  >
                    @if (lastSeason(); as last) {
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        (click)="pick(last)"
                      >
                        Show {{ label(last) }}
                      </button>
                    }
                  </sfl-state>
                } @else if (!tournament()) {
                  <sfl-state
                    kind="loading"
                    title="Loading games…"
                    [rows]="6"
                  />
                } @else if (tournament(); as t) {
                  @if (!t.rows.length) {
                    <sfl-state
                      title="No captains"
                      text="Nobody captained a published game in this season."
                    />
                  } @else {
                    <p class="k-small">
                      <b>{{ t.closed }} of {{ t.total }}</b>
                      pairs have met in the regular stage (the first
                      {{ t.regularGames }} games).
                      @if (t.entrants) {
                        {{ t.entrants }} entrants;
                        @if (t.playoffSize) {
                          the best {{ t.playoffSize }} go to the play-off.
                        } @else {
                          two captains: the one with more wins is the champion.
                        }
                      }
                    </p>
                    @if (duelOn()) {
                      <sfl-captains-pairs
                        [rows]="t.rows"
                        [met]="t.met"
                      />
                    } @else {
                      <div class="k-scroll cb-matrix-wrap">
                        <table class="cb-matrix">
                          <caption class="k-visually-hidden">
                            Record of each captain against every other captain
                          </caption>
                          <thead>
                            <tr>
                              <th
                                scope="col"
                                class="cb-corner"
                              >
                                <span class="k-visually-hidden">Captain</span>
                              </th>
                              @for (c of t.rows; track c.id) {
                                <th scope="col">{{ c.name }}</th>
                              }
                            </tr>
                          </thead>
                          <tbody>
                            @for (r of t.rows; track r.id) {
                              <tr>
                                <th scope="row">
                                  <a
                                    [routerLink]="['/players', r.id] | sflPage"
                                  >
                                    {{ r.name }}
                                  </a>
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
                      Row captain’s record against the column captain,
                      wins–draws–losses, by the score of the regular stage.
                      Yellow: the row leads, the brighter the clearer. Outlined:
                      the row trails. A dot: the pair has not met yet.
                    </p>
                  }
                }
              </sfl-card>
              @if (tournament(); as t) {
                @if (t.bracket.length) {
                  <sfl-card
                    [title]="
                      t.stage === 'regular'
                        ? 'Play-off, if the regular stage ended today'
                        : 'Play-off'
                    "
                  >
                    @if (duelOn()) {
                      <sfl-captains-bracket
                        [rounds]="t.bracket"
                        [champion]="t.champion"
                      />
                    } @else {
                      <div class="cb-bracket">
                        @for (r of t.bracket; track r.name) {
                          <section
                            class="cb-round"
                            [attr.aria-label]="r.name"
                          >
                            <h3 class="k-small k-muted">{{ r.name }}</h3>
                            @for (m of r.matches; track $index) {
                              <div
                                class="cb-match"
                                [attr.data-game]="m.game"
                              >
                                @for (side of [m.a, m.b]; track $index) {
                                  <div
                                    class="cb-side"
                                    [class.won]="side.won"
                                  >
                                    <span class="k-muted">
                                      {{ side.seed ?? '' }}
                                    </span>
                                    <span>{{ side.name }}</span>
                                  </div>
                                }
                                @if (m.score) {
                                  <div class="k-small k-muted">
                                    Game {{ m.game }} · {{ m.score }}
                                  </div>
                                }
                              </div>
                            }
                          </section>
                        }
                      </div>
                    }
                    <p class="k-hint">
                      After the regular stage the 8 best by win rate play
                      quarterfinals, semifinals and the final, one game each:
                      1–8, 4–5, 2–7, 3–6. A draw sends the higher seed on.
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
  protected readonly signed = signed;
  /** The names the calendar does not know are a note for the organizers only (S10.165). */
  protected readonly staff = inject(AuthService).isModerator;
  protected readonly seasonKeyOf = seasonKeyOf;
  protected readonly loading = steadyLoading(this.store.loading);
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = [
    '#:short',
    'Captain:person',
    'Games:num',
    'W:num',
    'D:num',
    'L:num',
    'Win rate:num',
    '1st draft:num',
    '2nd draft:num',
    '+/−:num',
    'Best streak:num',
  ];
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );
  /** The calendar is a view of the page, not a taste of cards or tables: it is not remembered. */
  protected readonly views = computed(() =>
    this.tournamentOn() ? ['Cards', 'Table', 'Calendar'] : ['Cards', 'Table'],
  );
  private readonly preferences = inject(PreferencesStore);
  protected readonly pickedView = signal<string | null>(null);
  protected readonly view = computed(
    () => this.pickedView() ?? this.preferences.view('Cards'),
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
  protected readonly nextSaturday = nextSaturdayText(new Date());
  protected readonly nextDay = dayText(nextSaturday(new Date()));
  protected readonly season = computed(() => seasonLabel(this.key()));

  protected readonly tq = new TableQuery([
    { key: 'name', label: 'Captain', type: 'text' },
    { key: 'games', label: 'Games', type: 'number' },
    { key: 'w', label: 'Wins', type: 'number' },
    { key: 'd', label: 'Draws', type: 'number' },
    { key: 'l', label: 'Losses', type: 'number' },
    { key: 'rate', label: 'Win rate %', type: 'number' },
    { key: 'first', label: '1st draft games', type: 'number' },
    { key: 'second', label: '2nd draft games', type: 'number' },
    { key: 'pm', label: '+/−', type: 'number' },
    { key: 'streak', label: 'Best streak', type: 'number' },
  ]);

  /** The published games of the season shown; null: all time, or still loading. */
  private readonly ledGames = computed(() => {
    const s = this.seasonGames();
    return s && String(s.season) === this.key()
      ? tournamentGames(s.games)
      : null;
  });
  protected readonly all = computed(() =>
    this.store
      .captains()
      .flatMap(p => {
        const m = seasonMetadata(p, this.key());
        const rec = m ? captainRecord(m, this.system()) : null;
        const games = this.ledGames();
        const sides = games && captainSides(games, p.id);
        if (!m || !rec || rec.games === 0) {
          return [];
        }
        return [
          {
            id: p.id,
            name: p.displayName,
            deceased: isDeceased(p),
            ini: lettersOf(p),
            avatar: pictureOf(p),
            no: p.number ?? null,
            ...rec,
            ...captainForm(m, this.system()),
            // By the games of the season; all time has none here
            first: sides?.first ?? null,
            second: sides?.second ?? null,
            pm: sides?.plusMinus ?? null,
          },
        ];
      })
      // fewer than 5 games go after the rest
      .sort(
        (a, b) =>
          Number(b.games >= 5) - Number(a.games >= 5) ||
          b.rate - a.rate ||
          b.games - a.games,
      )
      .map((r, i) => ({ ...r, rank: i + 1 })),
  );

  protected readonly rows = computed(() => this.tq.apply(this.all()));

  // ---- the captains tournament of the season (S10.136)
  private readonly gameApi = inject(GameService);
  private readonly playersApi = inject(PlayersService);
  private readonly features = inject(FeatureService);
  private readonly tournamentOn = computed(() =>
    this.features.isOn('FF_CAPTAINS_TOURNAMENT'),
  );
  /** The duel, the bars and each pair once (S10.190); off: the former page. */
  protected readonly duelOn = computed(() =>
    this.features.isOn('FF_CAPTAINS_DUEL'),
  );
  protected readonly rankingOn = computed(() =>
    this.features.isOn('FF_CAPTAINS_RANKING'),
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
    const t = this.tournament();
    return (
      t && nextDuel(t.pairs, t.met, this.all(), id => numbers.get(id) ?? null)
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
