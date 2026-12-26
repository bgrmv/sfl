import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  ALL_TIME,
  PlaceShiftComponent,
  PlayerChipComponent,
  PlayersService,
  PREVIOUS,
  RANGE,
  rankingRows,
  RatingCardComponent,
  signed,
} from '@entities/player';
import { seasonLabel } from '@sfl/domain';
import type { StatsRangeDTO } from '@sfl/schemas';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { TableQuery } from '@shared/lib/table-query';
import { PreferencesStore } from '@shared/store/preferences.store';
import {
  RatingSystemStore,
  seasonHasSystems,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT, steadyLoading } from '@shared/ui/kit';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import {
  parseQuery,
  personalDefaults,
  seasonRange,
  toParams,
  type StatsQuery,
} from '../model/stats-query';
import { placeTrends, statsRows } from '../model/stats-rows';
import { PEOPLE_POSITIONS, peopleSections } from '../model/people';
import { PlayersPeopleComponent } from './players-people';

type Load =
  | { state: 'loading' }
  | { state: 'ok'; data: StatsRangeDTO }
  | { state: 'error' };

/** The part of the address of Statistics this page has too. */
const ADDRESS = ['scope', 'season', 'active', 'view'] as const;
/** The look with people keeps its two filters there too (S10.198). */
const PEOPLE_ADDRESS = [...ADDRESS, 'role', 'captains'] as const;

/**
 * Players of a season or of the whole career (S10.187), each name a link to the page of the player.
 * One request, `GET /stats/players`: the numbers, the shift of the place (S10.57), the activity.
 */
@Component({
  selector: 'sfl-players-board-page',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    PlayersPeopleComponent,
    PlayerChipComponent,
    PlaceShiftComponent,
    RatingCardComponent,
    FormsModule,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlayersService],
  styles: `
    .place {
      white-space: nowrap;
    }
    .filters {
      margin-bottom: 8px;
    }
    .filters select {
      width: auto;
    }
  `,
  template: `
    <div class="k-page k-page--tight">
      <sfl-page-head
        title="Players"
        [lead]="lead()"
      >
        @if (peopleOn()) {
          <a
            *sflPage="'/stats'"
            sflBtn
            variant="ghost"
            routerLink="/stats"
            [queryParams]="statsParams()"
          >
            All numbers in Statistics
          </a>
        }
        <a
          *sflPage="'/compare'"
          sflBtn
          variant="ghost"
          routerLink="/compare"
        >
          ⇄ Compare
        </a>
      </sfl-page-head>

      @if (peopleOn()) {
        <div class="k-row filters">
          <ng-container [ngTemplateOutlet]="search" />
          <ng-container [ngTemplateOutlet]="scope" />
          <select
            class="k-select position"
            aria-label="Position"
            (change)="set({ role: $any($event.target).value || null })"
          >
            <option
              value=""
              [selected]="!query().role"
            >
              Any position
            </option>
            @for (p of positions; track p.key) {
              <option
                [value]="p.key"
                [selected]="p.key === query().role"
              >
                {{ p.name }}
              </option>
            }
          </select>
          <label class="k-check">
            <input
              type="checkbox"
              [checked]="query().captains"
              (change)="set({ captains: $any($event.target).checked })"
            />
            Captains
          </label>
          <ng-container [ngTemplateOutlet]="active" />
        </div>
        @if (problem()) {
          <ng-container [ngTemplateOutlet]="state" />
        } @else {
          <sfl-players-people
            [sections]="sections()"
            [all]="!!q().trim() || !!query().role || query().captains"
          />
          <p class="k-hint">
            Who played more goes first. Form: the last five games by the score,
            the newest on the right. The position is the usual one, without it
            the one played most.
          </p>
        }
      } @else {
        <sfl-card
          *sflFeature="'FF_PLAYERS_RANKING'"
          flag="FF_PLAYERS_RANKING"
        >
          <div class="k-row">
            <ng-container [ngTemplateOutlet]="scope" />
            <span class="k-grow"></span>
            <sfl-segmented
              label="View"
              [options]="views"
              [value]="view()"
              (changed)="set({ view: $event === 'Cards' ? 'cards' : 'table' })"
            />
          </div>
          <div class="k-row">
            <sfl-system-switch [season]="seasonKey()" />
            <span class="k-small">
              Scoring:
              <b>{{ system() }}</b>
              @if (!hasSystems()) {
                · the only system before S26/27
              }
              ·
              <a
                *sflPage="'/compare/systems'"
                class="k-link"
                routerLink="/compare/systems"
              >
                compare the systems
              </a>
            </span>
          </div>
          <div class="k-row">
            <ng-container [ngTemplateOutlet]="active" />
            <ng-container [ngTemplateOutlet]="search" />
          </div>

          @if (view() === 'Cards') {
            <sfl-sort-select [query]="tq" />
          }
          <sfl-filter-bar [query]="tq" />

          @if (problem()) {
            <ng-container [ngTemplateOutlet]="state" />
          } @else if (view() === 'Table') {
            <div class="k-scroll">
              <table class="k-table">
                <caption class="k-visually-hidden">
                  Player ranking, {{ system() }} rating system, {{ period() }}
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
                      Player
                    </th>
                    <th
                      sflSortKey="form"
                      [query]="tq"
                    >
                      Form
                      <sfl-metric-hint metric="form" />
                    </th>
                    <th
                      sflSortKey="days"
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
                      sflSortKey="og"
                      [query]="tq"
                      class="r"
                    >
                      OG
                      <sfl-metric-hint metric="ownGoals" />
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
                      sflSortKey="lr"
                      [query]="tq"
                      class="r"
                    >
                      Balance
                      <sfl-metric-hint metric="balance" />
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
                      sflSortKey="pts"
                      [query]="tq"
                      class="r"
                    >
                      Points
                      <sfl-metric-hint metric="points" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of rows(); track r.id) {
                    <tr>
                      <td class="place">
                        {{ r.rank }}
                        <sfl-place-shift [shift]="shifts().get(r.id)" />
                      </td>
                      <td>
                        <sfl-player-chip
                          [playerId]="r.id"
                          [name]="r.name"
                          [letters]="r.ini"
                          [deceased]="r.deceased"
                          [src]="r.avatar"
                          [number]="r.no"
                          [bold]="true"
                        />
                        @if (r.nickname) {
                          <div class="k-muted k-small">
                            {{ r.nickname }}
                          </div>
                        }
                      </td>
                      <td>
                        <sfl-form-dots
                          [form]="r.form"
                          [injured]="r.formInjured"
                        />
                      </td>
                      <td class="r">{{ r.days }}</td>
                      <td class="r">{{ r.goals }}</td>
                      <td class="r">{{ r.assists }}</td>
                      <td class="r">{{ r.og }}</td>
                      <td class="r">{{ signed(r.pm) }}</td>
                      <td class="r">{{ signed(r.lr) }}</td>
                      <td class="r">{{ r.mvp }}</td>
                      <td class="r">
                        <b>{{ r.pts }}</b>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="k-grid">
              @for (r of rows(); track r.id) {
                <sfl-rating-card
                  [rank]="r.rank"
                  [playerId]="r.id"
                  [name]="r.name"
                  [letters]="r.ini"
                  [value]="r.pts"
                >
                  <sfl-place-shift
                    card-badge
                    [shift]="shifts().get(r.id)"
                  />
                  <div class="k-muted k-small">
                    {{ r.no ? '№ ' + r.no + ' · ' : '' }}{{ r.days }} days · MVP
                    {{ r.mvp }}
                  </div>
                  <sfl-form-dots
                    [form]="r.form"
                    [injured]="r.formInjured"
                  />
                  <div class="k-small">
                    Goals {{ r.goals }} · Assist {{ r.assists }} · +/−
                    {{ signed(r.pm) }} · Balance {{ signed(r.lr) }}
                  </div>
                </sfl-rating-card>
              }
            </div>
          }
          <p class="k-hint">
            The mark next to the place is its change since the previous game: ▲
            up, ▼ down, – the same, NEW without a place before it. OG is own
            goals. Balance is the outcome as a number: +1 a win, 0 a draw, −1 a
            loss. Form: the last five outcomes, W win, D draw, L loss, ✚
            injured. The place is counted among the players shown: with Active
            only, among those who played in the last six months. Every number
            follows the rating system chosen above the table; a season before
            S26/27 has the ancient system only.
          </p>
          <div class="k-row k-between">
            <span class="k-muted k-small">
              Showing {{ rows().length }} of {{ total() }}
            </span>
          </div>
        </sfl-card>
      }

      <ng-template #scope>
        <sfl-segmented
          label="Games"
          [options]="scopeOptions"
          [value]="query().scope === 'career' ? 'Career' : 'Season'"
          (changed)="set({ scope: $event === 'Career' ? 'career' : 'season' })"
        />
        @if (query().scope === 'season') {
          <label
            class="k-visually-hidden"
            for="players-season"
          >
            Season
          </label>
          <select
            id="players-season"
            class="k-select"
            (change)="pickSeason(+$any($event.target).value)"
          >
            @for (s of seasons(); track s) {
              <option
                [value]="s"
                [selected]="s === query().season"
              >
                {{ label(s) }}
              </option>
            }
          </select>
        }
      </ng-template>
      <ng-template #active>
        <label class="k-check">
          <input
            type="checkbox"
            [checked]="query().active"
            (change)="set({ active: $any($event.target).checked })"
          />
          Active only
        </label>
      </ng-template>
      <ng-template #search>
        <div class="k-field k-grow">
          <label
            class="k-visually-hidden"
            for="q"
          >
            Search
          </label>
          <input
            id="q"
            class="k-input"
            placeholder="Search by name or number"
            [ngModel]="q()"
            (ngModelChange)="q.set($event)"
          />
        </div>
      </ng-template>
      <ng-template #state>
        @if (failed()) {
          <sfl-state
            kind="error"
            title="Players are not available"
            text="The server did not answer."
          >
            <button
              sflBtn
              size="sm"
              type="button"
              (click)="attempt.set(attempt() + 1)"
            >
              Try again
            </button>
          </sfl-state>
        } @else if (loading()) {
          <sfl-state
            kind="loading"
            title="Loading players…"
            [rows]="8"
            [columns]="!peopleOn() && view() === 'Table' ? skeletonColumns : []"
          />
        } @else if (nobody()) {
          @if (ranking().length) {
            <sfl-state
              icon="search"
              title="No players match"
              text="Nobody fits the search and the filters."
            >
              <button
                sflBtn
                size="sm"
                type="button"
                (click)="showEveryone()"
              >
                Show everyone
              </button>
            </sfl-state>
          } @else {
            <sfl-state
              title="No players yet"
              [text]="
                'The ranking appears here after the first published game. ' +
                nextSaturday
              "
            >
              @if (query().scope === 'season') {
                <button
                  sflBtn
                  size="sm"
                  type="button"
                  (click)="set({ scope: 'career' })"
                >
                  Show all time
                </button>
              }
            </sfl-state>
          }
        }
      </ng-template>
    </div>
  `,
})
export class PlayersBoardPageComponent {
  private readonly service = inject(PlayersService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(PreferencesStore);
  private readonly chosen = inject(RatingSystemStore).system;
  private readonly today = new Date();
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = [
    '#:short',
    'Player:person',
    'Form',
    'Days:num',
    'Goals:num',
    'Assists:num',
    'OG:num',
    '+/−:num',
    'Balance:num',
    'MVP:num',
    'Points:num',
  ];
  protected readonly views = ['Cards', 'Table'];
  protected readonly scopeOptions = ['Season', 'Career'];
  protected readonly q = signal('');
  protected readonly nextSaturday = nextSaturdayText(this.today);
  protected readonly signed = signed;
  protected readonly label = seasonLabel;

  private readonly params = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly features = inject(FeatureService);
  /** The look of S10.198: people by position; the numbers stay in Statistics. */
  protected readonly peopleOn = computed(() =>
    this.features.isOn('FF_PLAYERS_PEOPLE'),
  );
  private readonly keys = computed(
    (): readonly (typeof PEOPLE_ADDRESS)[number][] =>
      this.peopleOn() ? PEOPLE_ADDRESS : ADDRESS,
  );
  /** What an empty address means for this person (S10.169). */
  private readonly own = computed(() =>
    personalDefaults(this.preferences.current(), 'Ancient', this.today),
  );
  /** The season or the career, the activity and the view: the address keeps them (S10.187). */
  protected readonly query = computed((): StatsQuery => {
    const p = this.params();
    return {
      ...parseQuery(
        Object.fromEntries(this.keys().map(k => [k, p.get(k) ?? undefined])),
        this.today,
        this.own(),
      ),
      // Sums only: the numbers per game belong to Statistics
      values: 'total',
      min: 0,
    };
  });
  protected set(patch: Partial<StatsQuery>) {
    const all = toParams({ ...this.query(), ...patch }, this.today, this.own());
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: Object.fromEntries(this.keys().map(k => [k, all[k]])),
    });
  }
  protected pickSeason(season: number) {
    this.set({ season });
    this.preferences.opened(season);
  }

  protected readonly view = computed(() =>
    this.query().view === 'cards' ? 'Cards' : 'Table',
  );
  protected readonly seasonKey = computed(() =>
    this.query().scope === 'career' ? ALL_TIME : String(this.query().season),
  );
  protected readonly period = computed(() =>
    this.query().scope === 'career'
      ? 'all time'
      : seasonLabel(this.query().season),
  );
  /** Two systems from S26/27 only (S10.127): an older season is ancient. */
  protected readonly hasSystems = computed(() =>
    seasonHasSystems(this.seasonKey()),
  );
  protected readonly system = computed(() =>
    // People show no points: the outcomes by the score, which every game of every season has
    this.peopleOn()
      ? 'Ancient'
      : systemOfSeason(this.chosen(), this.seasonKey()),
  );

  /** Counts the tries of the reader after a failure. */
  protected readonly attempt = signal(0);
  private readonly asked = computed(() => ({
    season: this.seasonKey(),
    attempt: this.attempt(),
  }));
  private readonly load = toSignal(
    toObservable(this.asked).pipe(
      switchMap(({ season }) =>
        this.service.range(seasonRange(season)).pipe(
          map((data): Load => ({ state: 'ok', data })),
          catchError(() => of<Load>({ state: 'error' })),
          startWith<Load>({ state: 'loading' }),
        ),
      ),
    ),
    { initialValue: { state: 'loading' } as Load },
  );
  protected readonly loading = steadyLoading(
    computed(() => this.load().state === 'loading'),
  );
  protected readonly failed = computed(() => this.load().state === 'error');
  private readonly data = computed(() => {
    const l = this.load();
    return l.state === 'ok' ? l.data : null;
  });
  /** The seasons with games, the newest first; they stay while the next answer loads. */
  private readonly played = linkedSignal<StatsRangeDTO | null, number[]>({
    source: this.data,
    computation: (data, previous) =>
      data ? data.rounds.map(r => r.season) : (previous?.value ?? []),
  });
  protected readonly seasons = computed(() =>
    [...new Set([...this.played(), this.query().season])].sort((a, b) => b - a),
  );

  protected readonly ranking = computed(() =>
    rankingRows(this.data()?.players ?? [], RANGE, this.system()),
  );
  private readonly ranked = computed(() =>
    statsRows(this.ranking(), this.query()),
  );
  protected readonly shifts = computed(() => {
    const d = this.data();
    const before = d?.previous
      ? rankingRows(d.players, PREVIOUS, this.system())
      : null;
    return placeTrends(this.ranking(), before, this.query());
  });
  protected readonly total = computed(() => this.ranked().length);
  protected readonly lead = computed(() => {
    const d = this.data();
    return d
      ? `${this.total()} players · ${d.games} games · ${this.period()} · only published games count`
      : this.period();
  });
  protected readonly tq = new TableQuery([
    { key: 'name', label: 'Player', type: 'text' },
    { key: 'no', label: 'Number', type: 'number' },
    { key: 'form', label: 'Form', type: 'text' },
    { key: 'days', label: 'Days', type: 'number' },
    { key: 'goals', label: 'Goals', type: 'number' },
    { key: 'assists', label: 'Assists', type: 'number' },
    { key: 'og', label: 'Own goals', type: 'number' },
    { key: 'pm', label: '+/−', type: 'number' },
    { key: 'lr', label: 'Balance', type: 'number' },
    { key: 'mvp', label: 'MVP', type: 'number' },
    { key: 'pts', label: 'Points', type: 'number' },
    { key: 'rank', label: 'Place', type: 'number' },
  ]);
  protected readonly rows = computed(() =>
    this.tq.apply(
      statsRows(this.ranking(), { ...this.query(), q: this.q().trim() }),
    ),
  );
  /** The people of the choice: the search and the filters, the position apart. */
  private readonly people = computed(() =>
    statsRows(this.ranking(), {
      ...this.query(),
      role: null,
      q: this.q().trim(),
    }),
  );
  protected readonly positions = PEOPLE_POSITIONS;
  protected readonly sections = computed(() =>
    peopleSections(
      this.people(),
      new Map(
        (this.data()?.players ?? []).flatMap(p => {
          const position = p['position'];
          return typeof position === 'string' && position
            ? [[p.id, position] as const]
            : [];
        }),
      ),
      this.query().role,
    ),
  );
  protected readonly nobody = computed(() =>
    this.peopleOn() ? !this.sections().length : !this.rows().length,
  );
  protected readonly problem = computed(
    () => this.failed() || this.loading() || this.nobody(),
  );
  protected readonly statsParams = computed(() => {
    const { scope, season } = toParams(this.query(), this.today, this.own());
    return { scope, season };
  });
  protected showEveryone() {
    this.q.set('');
    this.tq.clear();
    this.set({ active: false, role: null, captains: false });
  }
}
