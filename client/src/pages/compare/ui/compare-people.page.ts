import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  Router,
  RouterLink,
  type Params,
} from '@angular/router';
import type { PlayerRecord, PlayersCompareDTO } from '@sfl/schemas';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import {
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  rankingRows,
  PlayerHeaderComponent,
} from '@entities/player';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';
import { FeatureService, KIT } from '@shared/ui/kit';
import {
  MODES,
  captainFormOf,
  captainRows,
  meetingRows,
  pickPair,
  playerRows,
  recordTiles,
  seasonParam,
  type CompareMode,
} from '../model/people-view';

type Load =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ok'; data: PlayersCompareDTO };

/**
 * Compare two players or two captains. FF_COMPARE_PEOPLE: numbers and form from
 * PlayersStatsStore. FF_COMPARE_TOGETHER: their games together and against each other and the
 * captains mode from `GET /stats/compare` (S10.59).
 */
@Component({
  selector: 'sfl-compare-people-page',
  imports: [
    NgTemplateOutlet,
    PlayerHeaderComponent,
    RouterLink,
    DateTextPipe,
    ...KIT,
  ],
  providers: [PlayersService, PlayersStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="Compare"
        lead="Two players side by side: numbers, form, and the games they played with and against each other."
      >
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="swap()"
        >
          ⇄ Swap
        </button>
      </sfl-page-head>
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else {
        <div class="k-row">
          <sfl-segmented
            label="Season"
            [options]="seasons()"
            [value]="season()"
            (changed)="pickSeason($event)"
          />
          <sfl-system-switch [season]="key()" />
          <sfl-segmented
            *sflFeature="'FF_COMPARE_TOGETHER'"
            label="Who to compare"
            [options]="modes"
            [value]="mode()"
            (changed)="pickMode($event)"
          />
        </div>
        <div class="k-grid">
          @for (side of sides(); track side.key) {
            <sfl-card flag="FF_COMPARE_PEOPLE">
              <div class="k-field">
                <label [for]="side.key">{{ side.title }}</label>
                <select
                  [id]="side.key"
                  class="k-select"
                  (change)="choose(side.key, $any($event.target).value)"
                >
                  @for (r of rows(); track r.id) {
                    <option
                      [value]="r.id"
                      [selected]="r.id === side.row?.id"
                    >
                      {{ r.name }}
                    </option>
                  }
                </select>
              </div>
              @if (side.row; as r) {
                <sfl-player-header
                  [name]="r.name"
                  [letters]="r.ini"
                  [accent]="side.key === 'a'"
                >
                  {{ r.no ? '№ ' + r.no : '' }}
                </sfl-player-header>
              }
            </sfl-card>
          }
        </div>

        @if (absent().length) {
          <p
            class="k-hint"
            role="status"
          >
            {{ absent().join(' and ') }}:
            {{ captains() ? 'no games as captain' : 'no games' }}
            in {{ season() }}, so somebody else is shown.
          </p>
        }

        @if (a() && b()) {
          <sfl-card
            flag="FF_COMPARE_PEOPLE"
            [title]="captains() ? 'Results as captain' : 'Numbers'"
          >
            @if (table().length) {
              <table class="k-table">
                <caption class="k-visually-hidden">
                  {{
                    captains()
                      ? 'Results of two captains'
                      : 'Numbers of two players'
                  }}
                </caption>
                <tbody>
                  @for (r of table(); track r.t) {
                    <tr>
                      <td class="r">
                        <b
                          [style.color]="
                            r.better === 'a' ? 'var(--sfl-accent)' : ''
                          "
                        >
                          {{ r.fa }}
                        </b>
                      </td>
                      <td
                        style="text-align: center"
                        class="k-muted"
                      >
                        {{ r.t }}
                        @if (r.metric; as metric) {
                          <sfl-metric-hint [metric]="metric" />
                        }
                      </td>
                      <td>
                        <b
                          [style.color]="
                            r.better === 'b' ? 'var(--sfl-accent)' : ''
                          "
                        >
                          {{ r.fb }}
                        </b>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
              <p class="k-hint">
                The leader of each row is in accent; equal numbers have no
                leader.
              </p>
            } @else {
              <ng-container [ngTemplateOutlet]="waiting" />
            }
          </sfl-card>
          <div class="k-grid">
            <sfl-card
              flag="FF_COMPARE_PEOPLE"
              [title]="captains() ? 'Form as captain' : 'Form'"
            >
              @for (side of forms(); track side.id) {
                <div class="k-row">
                  <b>{{ side.name }}</b>
                  <sfl-form-dots
                    [form]="side.form"
                    [injured]="side.formInjured"
                  />
                </div>
              }
            </sfl-card>
            <sfl-card
              *sflFeature="'FF_COMPARE_TOGETHER'"
              flag="FF_COMPARE_TOGETHER"
              [title]="
                captains()
                  ? 'Captains against each other'
                  : 'Together and against each other'
              "
            >
              @if (meetings(); as m) {
                @for (group of m.groups; track group.key) {
                  @if (!captains()) {
                    <h3 class="k-small k-muted">{{ group.title }}</h3>
                  }
                  <div
                    class="k-grid-sm"
                    [attr.data-record]="group.key"
                  >
                    @for (tile of group.tiles; track tile.label) {
                      <sfl-stat
                        [label]="tile.label"
                        [value]="tile.value"
                      />
                    }
                  </div>
                }
                @if (m.last.length) {
                  <h3 class="k-small k-muted">Last games</h3>
                  <ul
                    class="k-list"
                    data-last
                  >
                    @for (g of m.last; track g.id) {
                      <li>
                        <span class="k-grow">
                          <a [routerLink]="g.link | sflPage">{{ g.title }}</a>
                          <span class="k-muted k-small">
                            &ngsp;{{ g.playedAt | sflDate }}
                          </span>
                        </span>
                        <b class="k-num">{{ g.score }}</b>
                        <span class="k-small">{{ g.result }}</span>
                      </li>
                    }
                  </ul>
                }
                <p class="k-hint">
                  By the score of the game, the team of {{ a()!.name }} first. A
                  game where one of the two changed the team is not counted.
                </p>
              } @else {
                <ng-container [ngTemplateOutlet]="waiting" />
              }
            </sfl-card>
          </div>
        } @else {
          <sfl-state
            [title]="
              captains() ? 'Two captains are needed' : 'Two players are needed'
            "
            text="Players appear in the lists once they have published games in the season. Try another season."
          />
        }
      }

      <ng-template #waiting>
        @if (failed()) {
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
        } @else {
          <sfl-state kind="loading" />
        }
      </ng-template>
    </div>
  `,
})
export class ComparePeoplePageComponent {
  private readonly store = inject(PlayersStatsStore);
  private readonly playersService = inject(PlayersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly features = inject(FeatureService);
  protected readonly loading = this.store.loading;
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );

  /** The address keeps the choice: `?a=…&b=…&season=26-27&mode=captains`. */
  private readonly params = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  private readonly meetingsOn = computed(() =>
    this.features.isOn('FF_COMPARE_TOGETHER'),
  );
  protected readonly modes = MODES;
  protected readonly mode = computed<CompareMode>(() =>
    this.meetingsOn() && this.params().get('mode') === 'captains'
      ? 'Captains'
      : 'Players',
  );
  protected readonly captains = computed(() => this.mode() === 'Captains');

  private readonly keys = computed(() => [
    ...allSeasons(this.store.playersEntities()),
    'all',
  ]);
  protected readonly seasons = computed(() => this.keys().map(seasonLabel));
  protected readonly key = computed(
    () =>
      this.keys().find(k => seasonParam(k) === this.params().get('season')) ??
      this.keys()[0],
  );
  protected readonly season = computed(() => seasonLabel(this.key()));

  protected readonly rows = computed(() => {
    const all = rankingRows(
      this.store.playersEntities(),
      this.key(),
      this.system(),
    );
    return this.captains() ? all.filter(r => r.isCaptain) : all;
  });
  private readonly pair = computed(() =>
    pickPair(this.rows(), this.params().get('a'), this.params().get('b')),
  );
  protected readonly a = computed(() => this.pair()[0]);
  protected readonly b = computed(() => this.pair()[1]);
  protected readonly sides = computed(() => {
    const who = this.captains() ? 'Captain' : 'Player';
    return [
      { key: 'a', title: `${who} A`, row: this.a() },
      { key: 'b', title: `${who} B`, row: this.b() },
    ];
  });
  /** Who the address names and the season does not have. */
  protected readonly absent = computed(() => {
    const shown = this.pair().map(r => r?.id);
    const named = ['a', 'b'].map(side => this.params().get(side));
    return this.store
      .playersEntities()
      .filter(p => named.includes(p.id) && !shown.includes(p.id))
      .map(p => p.displayName);
  });

  protected readonly attempt = signal(0);
  private readonly request = computed(
    () => {
      const [a, b] = this.pair();
      return {
        ids: this.meetingsOn() && a && b ? ([a.id, b.id] as const) : null,
        season: this.key(),
        attempt: this.attempt(),
      };
    },
    // Another system or mode with the same two people is the same answer
    { equal: (x, y) => JSON.stringify(x) === JSON.stringify(y) },
  );
  private readonly answer = toSignal(
    toObservable(this.request).pipe(
      switchMap(({ ids, season }) =>
        ids
          ? this.playersService.compare(ids[0], ids[1], season).pipe(
              map((data): Load => ({ state: 'ok', data })),
              catchError(() => of<Load>({ state: 'error' })),
              startWith<Load>({ state: 'loading' }),
            )
          : of<Load>({ state: 'loading' }),
      ),
    ),
    { initialValue: { state: 'loading' } as Load },
  );
  protected readonly failed = computed(() => this.answer().state === 'error');
  private readonly comparison = computed(() => {
    const load = this.answer();
    if (load.state !== 'ok') return null;
    return this.system() === 'Positional'
      ? load.data.positional
      : load.data.ancient;
  });

  protected readonly forms = computed(() =>
    this.pair().flatMap(r =>
      r
        ? [
            {
              id: r.id,
              name: r.name,
              streak: 0,
              ...(this.captains()
                ? captainFormOf(
                    this.store.playersEntities(),
                    r.id,
                    this.key(),
                    this.system(),
                  )
                : { form: r.form, formInjured: r.formInjured }),
            },
          ]
        : [],
    ),
  );
  /** Empty while the answer of the captains is on its way. */
  protected readonly table = computed(() => {
    const [a, b] = this.pair();
    if (!a || !b) return [];
    if (!this.captains()) return playerRows(a, b);
    const both = this.comparison()?.captains;
    const [formA, formB] = this.forms();
    return both ? captainRows(both, [formA.streak, formB.streak]) : [];
  });
  protected readonly meetings = computed(() => {
    const [a, b] = this.pair();
    const c = this.comparison();
    if (!a || !b || !c) return null;
    const names = [a.name, b.name] as const;
    const against = (record: PlayerRecord) => ({
      key: 'against',
      title: 'Against each other',
      tiles: recordTiles(record, ['A wins', 'B wins']),
    });
    return this.captains()
      ? {
          groups: [against(c.captains.meetings)],
          last: meetingRows(c.captains.last, names),
        }
      : {
          groups: [
            against(c.against),
            {
              key: 'together',
              title: 'In one team',
              tiles: recordTiles(c.together, ['Wins', 'Losses']),
            },
          ],
          last: meetingRows(c.last, names),
        };
  });

  constructor() {
    // What the page chose itself goes to the address too, so a copied link opens the same two
    effect(() => {
      const [a, b] = this.pair();
      if (this.loading() || !a || !b) return;
      const shown = { a: a.id, b: b.id, season: seasonParam(this.key()) };
      const missing = Object.entries(shown).filter(
        ([name]) => !this.params().has(name),
      );
      if (missing.length)
        untracked(() => this.go(Object.fromEntries(missing), true));
    });
  }

  protected pickSeason(label: string) {
    this.go({ season: seasonParam(seasonKeyOf(label)) });
  }
  protected pickMode(mode: string) {
    this.go({ mode: mode === 'Captains' ? 'captains' : null });
  }
  protected choose(side: string, id: string) {
    const [a, b] = this.pair();
    const other = side === 'a' ? b : a;
    // The other one is chosen here too: the two change places
    if (other?.id === id) this.swap();
    else this.go({ a: a?.id, b: b?.id, [side]: id });
  }
  protected swap() {
    const [a, b] = this.pair();
    if (a && b) this.go({ a: b.id, b: a.id });
  }

  private go(queryParams: Params, replaceUrl = false) {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
