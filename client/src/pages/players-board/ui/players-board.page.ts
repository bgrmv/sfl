import {
  PreferencesStore,
  openingSeason,
} from '@shared/store/preferences.store';
import { steadyLoading } from '@shared/ui/kit';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { placeShifts, type PlaceShift } from '@sfl/domain';
import { catchError, of, startWith, switchMap } from 'rxjs';
import {
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  rankingRows,
  seasonTotals,
  signed,
  PlayerChipComponent,
  RatingCardComponent,
  PlaceShiftComponent,
  PREVIOUS,
  RANGE,
} from '@entities/player';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  seasonHasSystems,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { KIT } from '@shared/ui/kit';
import { seasonRange } from '../model/stats-query';
import { shiftRows } from '../model/stats-rows';

/**
 * Ranking of players (FF_PLAYERS_RANKING): PlayersStatsStore (players with metadata), the shift
 * of the place since the previous game from `GET /stats/players` (S10.57).
 */
@Component({
  selector: 'sfl-players-board-page',
  imports: [
    PlayerChipComponent,
    PlaceShiftComponent,
    RatingCardComponent,
    FormsModule,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlayersService, PlayersStatsStore],
  styles: `
    .place {
      white-space: nowrap;
    }
  `,
  template: `
    <div class="k-page k-page--tight">
      <sfl-page-head
        title="Players"
        [lead]="
          total() +
          ' players · ' +
          games() +
          ' games in ' +
          season() +
          ' · only published games count'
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

      <sfl-card
        *sflFeature="'FF_PLAYERS_RANKING'"
        flag="FF_PLAYERS_RANKING"
      >
        <div class="k-row">
          <sfl-segmented
            label="Season"
            [options]="seasons()"
            [value]="season()"
            (changed)="pick($event)"
          />
          <span class="k-grow"></span>
          <sfl-segmented
            label="View"
            [options]="views"
            [value]="view()"
            (changed)="pickedView.set($event)"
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
          <label class="k-check">
            <input
              type="checkbox"
              [(ngModel)]="activeOnly"
            />
            Active only
          </label>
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
        </div>

        @if (view() === 'Cards') {
          <sfl-sort-select [query]="tq" />
        }
        <sfl-filter-bar [query]="tq" />

        @if (loading()) {
          <sfl-state
            kind="loading"
            title="Loading players…"
            [rows]="8"
            [columns]="view() === 'Table' ? skeletonColumns : []"
          />
        } @else if (!rows().length) {
          @if (q() || tq.filters().length) {
            <sfl-state
              icon="search"
              title="No players match"
              text="Nobody in this season fits the search and the filters."
            >
              <button
                sflBtn
                size="sm"
                type="button"
                (click)="q.set(''); tq.clear()"
              >
                Clear search and filters
              </button>
            </sfl-state>
          } @else {
            <sfl-state
              title="No players yet"
              [text]="
                'The ranking appears here after the first published game. ' +
                nextSaturday
              "
            />
          }
        } @else if (view() === 'Table') {
          <div class="k-scroll">
            <table class="k-table">
              <caption class="k-visually-hidden">
                Player ranking, {{ system() }} rating system, season 2026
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
                        [deceased]="r.deceased"
                        [src]="r.avatar"
                        [letters]="r.ini"
                        [number]="r.no"
                        [bold]="true"
                      />
                      @if (r.person) {
                        <div class="k-muted k-small">
                          <sfl-person-name
                            [name]="r.who.name"
                            [nickname]="r.who.nickname"
                            [surname]="r.who.surname"
                          >
                            {{ r.person }}
                          </sfl-person-name>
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
          loss. Form: the last five outcomes, W win, D draw, L loss, ✚ injured.
          Every number follows the rating system chosen above the table; a
          season before S26/27 has the ancient system only.
        </p>
        <div class="k-row k-between">
          <span class="k-muted k-small">
            Showing {{ rows().length }} of {{ total() }}
          </span>
        </div>
      </sfl-card>
    </div>
  `,
})
export class PlayersBoardPageComponent {
  private readonly store = inject(PlayersStatsStore);
  private readonly service = inject(PlayersService);
  protected readonly loading = steadyLoading(this.store.loading);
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
  private readonly chosen = inject(RatingSystemStore).system;
  private readonly preferences = inject(PreferencesStore);
  protected readonly pickedView = signal<string | null>(null);
  protected readonly view = computed(
    () => this.pickedView() ?? this.preferences.view('Table'),
  );
  protected readonly q = signal('');
  protected readonly nextSaturday = nextSaturdayText(new Date());
  protected activeOnly = true;
  protected readonly signed = signed;

  private readonly keys = computed(() => [
    ...allSeasons(this.store.playersEntities()),
    'all',
  ]);
  protected readonly seasons = computed(() => this.keys().map(seasonLabel));
  private readonly picked = signal<string | null>(null);
  protected readonly season = computed(() =>
    seasonLabel(
      this.picked() ?? openingSeason(this.preferences.current(), this.keys()),
    ),
  );
  protected pick(label: string) {
    this.picked.set(seasonKeyOf(label));
    this.preferences.opened(seasonKeyOf(label));
  }
  protected readonly seasonKey = computed(() => seasonKeyOf(this.season()));
  /** Two systems from S26/27 only (S10.127): an older season is ancient. */
  protected readonly hasSystems = computed(() =>
    seasonHasSystems(this.seasonKey()),
  );
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.seasonKey()),
  );

  private readonly ranking = computed(() =>
    rankingRows(
      this.store.playersEntities(),
      seasonKeyOf(this.season()),
      this.system(),
    ),
  );
  /** The tables with and without the last game of the season; `null` while there is no answer. */
  private readonly period = toSignal(
    toObservable(this.seasonKey).pipe(
      switchMap(season =>
        this.service.range(seasonRange(season)).pipe(
          // The ranking stays without the marks
          catchError(() => of(null)),
          startWith(null),
        ),
      ),
    ),
    { initialValue: null },
  );
  protected readonly shifts = computed(() => {
    const p = this.period();
    if (!p) return new Map<string, PlaceShift>();
    const table = (key: string) =>
      shiftRows(rankingRows(p.players, key, this.system()));
    return placeShifts(table(RANGE), p.previous ? table(PREVIOUS) : null);
  });
  protected readonly total = computed(
    () => this.store.playersEntities().length,
  );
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
  protected readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.tq.apply(
      this.ranking().filter(
        p => !q || p.name.toLowerCase().includes(q) || String(p.no) === q,
      ),
    );
  });
  protected readonly games = computed(
    () => seasonTotals(this.store.playersEntities(), this.seasonKey()).games,
  );
}
