import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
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
import { KIT_TEXTS } from '@shared/i18n/kit';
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
  pairAxes,
  pickPair,
  playerRows,
  recordTiles,
  seasonParam,
  type CompareMode,
} from '../model/people-view';
import { captainsSummary, playersSummary } from '../model/summary';
import { COMPARE_TEXTS } from '../i18n';
import { CompareBarsComponent } from './compare-bars';
import { CompareBoardComponent } from './compare-board';

type Load =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ok'; data: PlayersCompareDTO };

/**
 * Compare two players or two captains. FF_PUBLIC_COMPARE_PEOPLE: numbers and form from
 * PlayersStatsStore. FF_PUBLIC_COMPARE_TOGETHER: their games together and against each other and the
 * captains mode from `GET /stats/compare` (S10.59). FF_PUBLIC_COMPARE_BARS: the board with the outcome
 * in words and the paired bars (S10.194); off, the table of numbers. FF_PUBLIC_COMPARE_RADAR: the
 * style of play of two players on one radar, from the same answer (S10.223).
 */
@Component({
  selector: 'sfl-compare-people-page',
  imports: [
    NgTemplateOutlet,
    PlayerHeaderComponent,
    RouterLink,
    DateTextPipe,
    CompareBoardComponent,
    CompareBarsComponent,
    ...KIT,
  ],
  providers: [PlayersService, PlayersStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pick {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: end;
      gap: 12px;
    }
    .radar {
      display: grid;
      justify-items: center;
      gap: 8px;
    }
    .radar sfl-radar {
      display: block;
      width: 100%;
      max-width: 320px;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 4px 20px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .line {
      width: 28px;
      border-top: 3px solid var(--sfl-accent);
    }
    .line.b {
      border-top: 3px dashed var(--sfl-team-red);
    }
    @media (max-width: 720px) {
      .pick {
        gap: 8px;
      }
      /* The arrows alone leave the room to the names; a screen reader still hears the word */
      .swap {
        position: absolute;
        overflow: hidden;
        width: 1px;
        height: 1px;
        clip-path: inset(50%);
      }
      .pairs {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
  template: `
    <div class="k-page">
      <sfl-page-head
        [title]="t().title"
        [lead]="t().lead"
      >
        @if (!bars()) {
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="swap()"
          >
            ⇄ {{ t().swap }}
          </button>
        }
        @if (a() && b()) {
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="copyLink()"
          >
            {{ t().copy }}
          </button>
        }
        <span
          class="k-small"
          role="status"
          data-copied
        >
          @switch (copied()) {
            @case ('yes') {
              {{ t().copied }}
            }
            @case ('no') {
              {{ t().notCopied }}
            }
          }
        </span>
      </sfl-page-head>
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else {
        <div class="k-row">
          <sfl-segmented
            [label]="k().season"
            [options]="seasons()"
            [value]="season()"
            (changed)="pickSeason($event)"
          />
          <sfl-system-switch [season]="key()" />
          <sfl-segmented
            *sflFeature="'FF_PUBLIC_COMPARE_TOGETHER'"
            [label]="t().who"
            [options]="modes"
            [labels]="t().modes"
            [value]="mode()"
            (changed)="pickMode($event)"
          />
        </div>
        @if (bars()) {
          <div class="pick">
            @for (side of sides(); track side.key) {
              @if (side.key === 'b') {
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  (click)="swap()"
                >
                  ⇄
                  <span class="swap">{{ t().swap }}</span>
                </button>
              }
              <ng-container
                [ngTemplateOutlet]="picker"
                [ngTemplateOutletContext]="{ $implicit: side }"
              />
            }
          </div>
        } @else {
          <div class="k-grid">
            @for (side of sides(); track side.key) {
              <sfl-card flag="FF_PUBLIC_COMPARE_PEOPLE">
                <ng-container
                  [ngTemplateOutlet]="picker"
                  [ngTemplateOutletContext]="{ $implicit: side }"
                />
                @if (side.row; as r) {
                  <sfl-player-header
                    [person]="r.id"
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
        }

        @if (absent().length) {
          <p
            class="k-hint"
            role="status"
          >
            <sfl-people-text
              [text]="
                t().absent(
                  absentNames(),
                  key() === 'all' ? '' : season(),
                  captains()
                )
              "
              [people]="absent()"
            />
          </p>
        }

        @if (a() && b()) {
          @if (board(); as s) {
            <sfl-compare-board
              [a]="s[0]"
              [b]="s[1]"
              [summary]="summary()"
            />
          }
          <sfl-card
            flag="FF_PUBLIC_COMPARE_PEOPLE"
            [title]="captains() ? t().captainResults : t().numbers"
          >
            @if (bars() && table().length) {
              <sfl-compare-bars
                [rows]="table()"
                [caption]="caption()"
                [aName]="a()!.name"
                [bName]="b()!.name"
                [aPerson]="a()!.id"
                [bPerson]="b()!.id"
              />
            } @else if (table().length) {
              <table class="k-table">
                <caption class="k-visually-hidden">
                  {{ caption() }}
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
                {{ t().accentHint }}
              </p>
            } @else {
              <ng-container [ngTemplateOutlet]="waiting" />
            }
          </sfl-card>
          <div class="k-grid">
            @if (!bars()) {
              <sfl-card
                flag="FF_PUBLIC_COMPARE_PEOPLE"
                [title]="captains() ? t().captainForm : t().form"
              >
                @for (side of forms(); track side.id) {
                  <div class="k-row">
                    <b>
                      <sfl-person-name
                        [of]="side.id"
                        [text]="side.name"
                      />
                    </b>
                    &ngsp;
                    <sfl-form-dots
                      [form]="side.form"
                      [injured]="side.formInjured"
                    />
                  </div>
                }
              </sfl-card>
            }
            @if (radar().length) {
              <sfl-card
                flag="FF_PUBLIC_COMPARE_RADAR"
                [title]="t().style"
              >
                <div class="radar">
                  <sfl-radar
                    [axes]="radar()"
                    [names]="[a()!.name, b()!.name]"
                  />
                  <ul
                    class="legend"
                    data-radar-legend
                  >
                    @for (side of sides(); track side.key) {
                      <li>
                        <span
                          class="line"
                          [class.b]="side.key === 'b'"
                        ></span>
                        <sfl-person-name
                          [of]="side.row!.id"
                          [text]="side.row!.name"
                        />
                      </li>
                    }
                  </ul>
                </div>
                <p class="k-hint">{{ t().styleHint }}</p>
              </sfl-card>
            }
            <sfl-card
              *sflFeature="'FF_PUBLIC_COMPARE_TOGETHER'"
              flag="FF_PUBLIC_COMPARE_TOGETHER"
              [title]="captains() ? t().captainsMeet : t().together"
            >
              @if (meetings(); as m) {
                @for (group of m.groups; track group.key) {
                  @if (!captains()) {
                    <h3 class="k-small k-muted">{{ group.title }}</h3>
                  }
                  <div
                    class="k-grid-sm"
                    [class.pairs]="bars()"
                    [attr.data-record]="group.key"
                  >
                    @for (tile of group.tiles; track tile.label) {
                      <sfl-stat
                        [label]="tile.label"
                        [people]="people()"
                        [value]="tile.value"
                      />
                    }
                  </div>
                }
                @if (m.last.length) {
                  <h3 class="k-small k-muted">{{ t().lastGames }}</h3>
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
                        <sfl-people-text
                          class="k-small"
                          [text]="g.result"
                          [people]="people()"
                        />
                      </li>
                    }
                  </ul>
                }
                <p class="k-hint">
                  {{ t().lastHint }}
                </p>
              } @else {
                <ng-container [ngTemplateOutlet]="waiting" />
              }
            </sfl-card>
          </div>
        } @else {
          <sfl-state
            [title]="t().twoNeeded[mode()]"
            [text]="t().twoNeededText"
          />
        }
      }

      <ng-template
        #picker
        let-side
      >
        <div class="k-field">
          <span class="k-label">{{ side.title }}</span>
          <sfl-select
            [label]="side.title"
            [options]="options()"
            [value]="side.row?.id ?? null"
            [clearable]="false"
            (valueChange)="$event && choose(side.key, $event)"
          />
        </div>
      </ng-template>

      <ng-template #waiting>
        @if (failed()) {
          <sfl-state
            kind="error"
            [title]="t().failed"
            [text]="t().failedText"
          >
            <button
              sflBtn
              type="button"
              (click)="attempt.set(attempt() + 1)"
            >
              {{ t().again }}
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
  protected readonly t = COMPARE_TEXTS;
  protected readonly k = KIT_TEXTS;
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
    this.features.isOn('FF_PUBLIC_COMPARE_TOGETHER'),
  );
  protected readonly bars = computed(() =>
    this.features.isOn('FF_PUBLIC_COMPARE_BARS'),
  );
  protected readonly modes = MODES;
  protected readonly mode = computed<CompareMode>(() =>
    this.meetingsOn() && this.params().get('mode') === 'captains'
      ? 'captains'
      : 'players',
  );
  protected readonly captains = computed(() => this.mode() === 'captains');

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
  protected readonly options = computed(() =>
    this.rows().map(r => ({ id: r.id, label: r.name, person: r.id })),
  );
  private readonly pair = computed(() =>
    pickPair(this.rows(), this.params().get('a'), this.params().get('b')),
  );
  protected readonly a = computed(() => this.pair()[0]);
  protected readonly b = computed(() => this.pair()[1]);
  protected readonly sides = computed(() => {
    const who = COMPARE_TEXTS().side[this.mode()];
    return [
      { key: 'a', title: who('A'), row: this.a() },
      { key: 'b', title: who('B'), row: this.b() },
    ];
  });
  protected readonly people = computed(() =>
    this.pair().flatMap(r => (r ? [{ id: r.id, name: r.name }] : [])),
  );
  /** Who the address names and the season does not have. */
  protected readonly absent = computed(() => {
    const shown = this.pair().map(r => r?.id);
    const named = ['a', 'b'].map(side => this.params().get(side));
    return this.store
      .playersEntities()
      .filter(p => named.includes(p.id) && !shown.includes(p.id))
      .map(p => ({ id: p.id, name: p.displayName }));
  });
  protected readonly absentNames = computed(() =>
    this.absent()
      .map(p => p.name)
      .join(', '),
  );

  /** What the button says; another choice is another link. */
  protected readonly copied = linkedSignal<unknown, 'yes' | 'no' | null>({
    source: this.params,
    computation: () => null,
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
  protected readonly caption = computed(
    () => COMPARE_TEXTS().caption[this.mode()],
  );
  /** The two sides of the board; `null` with the flag off or without a pair. */
  protected readonly board = computed(() => {
    const [a, b] = this.pair();
    const [formA, formB] = this.forms();
    return this.bars() && a && b
      ? ([
          { ...formA, no: a.no },
          { ...formB, no: b.no },
        ] as const)
      : null;
  });
  protected readonly summary = computed(() => {
    const [a, b] = this.pair();
    if (!a || !b) return '';
    if (!this.captains()) return playersSummary(a, b);
    const both = this.comparison()?.captains;
    return both ? captainsSummary([a.name, b.name], both) : '';
  });
  protected readonly radar = computed(() => {
    const c = this.comparison();
    return c &&
      !this.captains() &&
      this.features.isOn('FF_PUBLIC_COMPARE_RADAR')
      ? pairAxes(c.style)
      : [];
  });
  protected readonly meetings = computed(() => {
    const [a, b] = this.pair();
    const c = this.comparison();
    if (!a || !b || !c) return null;
    const names = [a.name, b.name] as const;
    const t = COMPARE_TEXTS();
    const against = (record: PlayerRecord) => ({
      key: 'against',
      title: t.against,
      tiles: recordTiles(
        record,
        this.bars()
          ? [t.winsOf(a.name), t.winsOf(b.name)]
          : [t.winsOf('A'), t.winsOf('B')],
      ),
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
              title: t.oneTeam,
              tiles: recordTiles(c.together, [t.wins, t.losses]),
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
    this.go({ mode: mode === 'captains' ? 'captains' : null });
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

  /** The address keeps the whole choice, see `params`. */
  protected async copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set('yes');
    } catch {
      this.copied.set('no');
    }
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
