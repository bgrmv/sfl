import {
  PreferencesStore,
  openingSeason,
} from '@shared/store/preferences.store';
import { steadyLoading } from '@shared/ui/kit';
import {
  friendlyDay,
  UPSET_MAX_EXPECTED,
  placeInSeason,
  saturdaysOfSeason,
  seasonLabel,
  seasonOf,
} from '@sfl/domain';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, startWith, switchMap } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  Injector,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type { MvpPlace, SkippedWeek } from '@sfl/schemas';
import { dayText, utcDay } from '@shared/lib/dates';
import { GamesFeed } from '../model/games-feed';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  boardQuery,
  GAMES_VIEWS,
  parseBoardQuery,
  type GamesView,
} from '../model/board-query';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { TableQuery, type FilterField } from '@shared/lib/table-query';
import {
  EnumGameStatus,
  GAMES_PORTION,
  GameService,
  GamesStore,
  seasonRibbon,
  type IGameDTO,
  gameCard,
  isUnpublished,
} from '@entities/game';
import { injectCovers, MediaService } from '@entities/media';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { byName, percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { FeatureService, KIT } from '@shared/ui/kit';
import { GAMES_TEXTS } from '../i18n';
import { GamesCourseComponent } from './games-course';
import { GamesPostersComponent } from './games-posters';
import { GamesSeasonComponent } from './games-season';

/**
 * Games list of the design. LIVE (FF_PUBLIC_GAMES_LIST): published games of the season, newest first,
 * in portions of 10 as the reader scrolls (`GamesFeed`, S10.102): as posters, as the course of
 * each game or as a table (S10.181, FF_PUBLIC_GAMES_VIEWS); the ribbon of the season
 * and the view Season read the whole season (GamesStore). No status and no editing here: drafts live in the
 * admin area, and the staff may tick Drafts to see them here too (S10.30). The filters stand over the
 * table and work on the games loaded so far.
 */
@Component({
  selector: 'sfl-games-board-page',
  imports: [
    RouterLink,
    GamesPostersComponent,
    GamesSeasonComponent,
    GamesCourseComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The day and the month stay on one line on a phone (S10.175) */
    .date {
      min-width: 124px;
    }
    /* Under the name of the game: on a phone the score stays in sight */
    .upset {
      display: block;
      max-width: 18ch;
    }
    .feed-end {
      justify-content: center;
      min-height: 40px;
      margin-top: var(--sfl-gap);
    }
    .views {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 10px 12px;
      margin-bottom: 16px;
    }
    .skipped {
      margin: 0 0 12px;
      padding: 0;
      list-style: none;
      overflow-wrap: anywhere;
    }
    .views .k-select {
      width: auto;
      min-height: 44px;
      font-weight: 600;
    }
    .views sfl-segmented {
      width: 100%;
      max-width: 440px;
      justify-self: end;
    }
    .views .k-check {
      grid-column: 1 / -1;
    }
    @media (max-width: 560px) {
      .views {
        grid-template-columns: minmax(0, 1fr);
      }
      .views .k-select {
        width: 100%;
      }
    }
    sfl-filter-bar {
      display: block;
      margin-bottom: 12px;
    }
    /* A name and its medal stay together (S10.165) */
    .mvp {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-right: 12px;
    }
  `,
  providers: [
    GameService,
    GamesStore,
    MediaService,
    PlayersService,
    PlayersStore,
  ],
  template: `
    <div
      class="k-page k-compact"
      [class.k-page--narrow]="!views()"
    >
      <sfl-page-head
        [title]="t().title"
        [lead]="t().lead"
      />

      <section
        *sflFeature="'FF_PUBLIC_GAMES_LIST'"
        [attr.aria-label]="t().list"
      >
        <div class="views">
          <select
            class="k-select"
            [attr.aria-label]="t().season"
            (change)="pickSeason($any($event.target).value)"
          >
            @for (s of seasons; track s) {
              <option
                [value]="s"
                [selected]="s === season()"
              >
                {{ seasonNames[$index] }}
              </option>
            }
          </select>
          @if (views()) {
            <sfl-segmented
              [label]="t().how"
              [options]="viewKeys"
              [labels]="t().views"
              [value]="view()"
              (changed)="choose($event)"
            />
          }
          @if (canDrafts()) {
            <label
              class="k-check"
              data-testid="drafts"
            >
              <input
                type="checkbox"
                [checked]="drafts()"
                (change)="drafts.set($any($event.target).checked)"
              />
              {{ t().drafts }}
            </label>
          }
          @if (canUpsets()) {
            <label
              class="k-check"
              data-testid="upsets"
            >
              <input
                type="checkbox"
                [checked]="upsets()"
                (change)="upsets.set($any($event.target).checked)"
              />
              {{ t().upsets }}
            </label>
          }
        </div>
        <sfl-season-ribbon
          *sflFeature="'FF_PUBLIC_DESIGN_SEASON_RIBBON'"
          [cells]="ribbon()"
          [label]="t().saturdays(seasonName())"
        />
        @if (skippedLines().length) {
          <ul
            class="skipped k-small k-muted"
            [attr.aria-label]="t().weeksOff"
          >
            @for (w of skippedLines(); track w.number) {
              <li>
                {{ t().noGameOn(w.date) }}{{ w.reason ? '. ' + w.reason : '' }}
              </li>
            }
          </ul>
        }
        @if (shown() === 'table') {
          <sfl-ready-filters [query]="tq()" />
        }
        @if (loading() || (shown() === 'season' && wholeLoading())) {
          <sfl-state
            kind="loading"
            [title]="t().loading"
            [rows]="6"
            [columns]="skeletonColumns()"
          />
        } @else if (feed.error() && !published().length) {
          <!-- A failed answer is not an empty season: the line with «Try again» is below -->
        } @else if (!published().length && onlyUpsets()) {
          <sfl-state
            icon="search"
            [title]="t().noUpsets(seasonName())"
            [text]="t().noUpsetsText(asPercent(upsetMax))"
          >
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="upsets.set(false)"
            >
              {{ t().allGames }}
            </button>
          </sfl-state>
        } @else if (!published().length) {
          <sfl-state
            icon="games"
            [title]="current() ? t().none : t().noneInSeason"
            [text]="
              current()
                ? t().noneSoon(seasonName()) + ' ' + nextSaturday()
                : t().nonePublished(seasonName())
            "
          >
            <button
              sflBtn
              size="sm"
              type="button"
              (click)="pickSeason(current() ? seasons[1] : seasons[0])"
            >
              {{ t().show(current() ? seasonNames[1] : seasonNames[0]) }}
            </button>
          </sfl-state>
        } @else if (shown() === 'posters') {
          <sfl-games-posters
            [games]="published()"
            [covers]="covers()"
          />
        } @else if (shown() === 'season') {
          <sfl-games-season
            [games]="whole()"
            [covers]="covers()"
          />
        } @else if (shown() === 'goals') {
          <sfl-games-course [games]="leagueOnly()" />
        } @else if (!rows().length) {
          <sfl-state
            icon="search"
            [title]="t().noMatch"
            [text]="t().noMatchText"
          >
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="tq().clear()"
            >
              {{ t().clear }}
            </button>
          </sfl-state>
        } @else {
          <div class="k-scroll">
            <table class="k-table">
              <caption class="k-visually-hidden">{{ t().list }}</caption>
              <thead>
                <tr>
                  <th
                    sflSortKey="number"
                    [query]="tq()"
                  >
                    {{ t().game }}
                  </th>
                  <th
                    sflSortKey="ts"
                    [query]="tq()"
                  >
                    {{ t().date }}
                  </th>
                  <th
                    sflSortKey="goals"
                    [query]="tq()"
                    class="r"
                  >
                    {{ t().score }}
                  </th>
                  <th
                    sflSortKey="mvp"
                    [query]="tq()"
                  >
                    MVP
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (g of rows(); track g.number) {
                  <tr>
                    <td>
                      <a
                        class="k-link"
                        [routerLink]="
                          ['/games/details', g.season, g.no] | sflPage
                        "
                      >
                        {{ league().game(g.no) }}
                      </a>
                      @if (g.draft) {
                        <sfl-badge tone="outline">{{ t().draft }}</sfl-badge>
                      }
                      @if (g.upset; as percent) {
                        <small
                          class="upset k-muted"
                          data-upset
                        >
                          {{ t().upset(asPercent(percent)) }}
                        </small>
                      }
                    </td>
                    <td class="k-muted date">{{ g.date }}</td>
                    <td class="r">
                      <b class="k-num">{{ g.a }} : {{ g.b }}</b>
                    </td>
                    <td>
                      @for (m of g.mvps; track $index; let last = $last) {
                        <span class="mvp">
                          @if (m.place) {
                            <sfl-mvp-medal [place]="m.place" />
                          }
                          <span>
                            <sfl-person-name
                              [of]="m.id"
                              [text]="m.name"
                            />
                            <span
                              [textContent]="m.place || last ? '' : ', '"
                            ></span>
                          </span>
                        </span>
                      } @empty {
                        –
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <!-- The end of the list: in sight, it asks the next portion; the button does the same by hand -->
        <div
          #end
          class="k-row feed-end"
          [style.display]="shown() === 'season' ? 'none' : null"
          data-feed-end
        >
          @if (feed.error()) {
            <span class="k-small k-muted">{{ t().failed }}</span>
          }
          @if (!feed.done() && !feed.first()) {
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              data-more
              [disabled]="feed.loading()"
              (click)="feed.more()"
            >
              {{
                feed.loading() ? t().wait : feed.error() ? t().again : t().more
              }}
            </button>
          } @else if (feed.done() && published().length > portion) {
            <span class="k-small k-muted">
              {{ t().all }}
            </span>
          }
        </div>
      </section>
    </div>
  `,
})
export class GamesBoardPageComponent {
  protected readonly t = GAMES_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  private readonly store = inject(GamesStore);
  private readonly players = inject(PlayersStore);
  private readonly names = computed(
    () =>
      new Map(this.players.playersEntities().map(p => [p.id, p.displayName])),
  );
  private readonly thisYear = seasonOf(new Date());
  protected readonly seasons = [
    String(this.thisYear),
    String(this.thisYear - 1),
    String(this.thisYear - 2),
  ];
  /** The address keeps 2027, the page says S26/27 as every other one (S10.166). */
  protected readonly seasonNames = this.seasons.map(s =>
    seasonLabel(Number(s)),
  );
  protected readonly nextSaturday = computed(() =>
    nextSaturdayText(new Date()),
  );
  protected readonly current = computed(
    () => this.season() === this.seasons[0],
  );
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly preferences = inject(PreferencesStore);
  /** The season an empty address opens for this person (S10.169). */
  private readonly own = openingSeason(
    this.preferences.current(),
    this.seasons,
  );
  private readonly initial = parseBoardQuery(
    {
      season: this.route.snapshot.queryParamMap.get('season'),
      drafts: this.route.snapshot.queryParamMap.get('drafts'),
      view: this.route.snapshot.queryParamMap.get('view'),
      upsets: this.route.snapshot.queryParamMap.get('upsets'),
    },
    this.seasons,
    this.own,
  );
  protected readonly season = signal(this.initial.season);
  protected pickSeason(season: string) {
    this.season.set(season);
    this.preferences.opened(season);
  }
  protected readonly seasonName = computed(() =>
    seasonLabel(Number(this.season())),
  );
  private readonly features = inject(FeatureService);
  /** The posters, the season and the course of the games (S10.181); without the flag, the table. */
  protected readonly views = computed(() =>
    this.features.isOn('FF_PUBLIC_GAMES_VIEWS'),
  );
  protected readonly view = signal<GamesView>(this.initial.view);
  protected readonly shown = computed<GamesView>(() =>
    this.views() ? this.view() : 'table',
  );
  protected readonly viewKeys = GAMES_VIEWS;
  protected choose(view: string) {
    this.view.set(GAMES_VIEWS.find(v => v === view) ?? GAMES_VIEWS[0]);
  }
  private readonly service = inject(GameService);
  private readonly auth = inject(AuthService);
  /** The drafts are for those who confirm games: a preview of the list (S10.30). */
  protected readonly canDrafts = computed(() => this.auth.can('games.confirm'));
  protected readonly drafts = signal(this.initial.drafts);
  protected readonly showDrafts = computed(
    () => this.canDrafts() && this.drafts(),
  );
  /** The unexpected wins (S10.238); the view Season is about the whole season. */
  private readonly withUpsets = computed(() =>
    this.features.isOn('FF_PUBLIC_GAMES_UPSETS'),
  );
  protected readonly canUpsets = computed(
    () => this.withUpsets() && this.shown() !== 'season',
  );
  protected readonly upsets = signal(this.initial.upsets);
  protected readonly onlyUpsets = computed(
    () => this.canUpsets() && this.upsets(),
  );
  protected readonly upsetMax = UPSET_MAX_EXPECTED;
  protected readonly asPercent = (n: number) => percentText(n / 100);
  /** The friendly games stand between the Saturdays by their day (S10.228). */
  private readonly withFriendly = computed(() =>
    this.features.isOn('FF_PUBLIC_GAMES_FRIENDLY'),
  );
  protected readonly portion = GAMES_PORTION;
  protected readonly feed = new GamesFeed<IGameDTO>(
    (season, offset) =>
      this.onlyUpsets()
        ? this.service.findPublished(
            season,
            offset,
            GAMES_PORTION,
            this.showDrafts(),
            this.withFriendly() ? 'all' : undefined,
            true,
          )
        : this.withFriendly()
          ? this.service.findPublished(
              season,
              offset,
              GAMES_PORTION,
              this.showDrafts(),
              'all',
            )
          : this.showDrafts()
            ? this.service.findPublished(season, offset, GAMES_PORTION, true)
            : this.service.findPublished(season, offset),
    GAMES_PORTION,
  );
  protected readonly loading = steadyLoading(this.feed.first);
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = computed(() => {
    const { game, date, score } = GAMES_TEXTS();
    return [game, date, `${score}:num`, 'MVP'];
  });

  constructor() {
    effect(() => {
      const season = Number(this.season());
      // The ribbon wants the whole season; the list comes in portions
      this.store.initGamesStore({ season });
      this.feed.open(
        season,
        `${this.showDrafts() ? 'drafts' : ''}${this.withFriendly() ? ' friendly' : ''}${this.onlyUpsets() ? ' upsets' : ''}`,
      );
    });
    // Scrolling to the end asks the next portion (a browser without the observer has the button)
    const destroy = inject(DestroyRef);
    // A render hook runs outside the injection context: the effect gets the injector (NG0203)
    const injector = inject(Injector);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) this.feed.more();
      });
      const watch = effect(
        () => {
          observer.disconnect();
          // Watched anew after each portion: a short one may leave the end in sight
          this.feed.items();
          // Under the skeleton the end is always in sight: it would load the whole season
          if (this.loading() || this.shown() === 'season') return;
          const el = this.end()?.nativeElement;
          if (el) observer.observe(el);
        },
        { injector },
      );
      destroy.onDestroy(() => {
        watch.destroy();
        observer.disconnect();
      });
    });
    // The choice is in the address: a link and the back button keep it
    effect(() => {
      void this.router.navigate([], {
        queryParams: boardQuery(
          this.season(),
          this.seasons[0],
          this.showDrafts(),
          this.own,
          this.view(),
          this.onlyUpsets(),
        ),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  protected readonly ribbon = computed(() =>
    seasonRibbon(
      // Outside the admin area a draft is not shown, even to the staff
      this.store
        .gamesEntities()
        .filter(
          g =>
            g.status === EnumGameStatus.Published ||
            g.status === EnumGameStatus.Skipped ||
            (this.showDrafts() && isUnpublished(g.status)),
        ),
      Number(this.season()),
      new Date(),
      id => this.names().get(id),
      this.skipped().map(w => w.number),
    ),
  );
  /** The weeks without a game and why (S10.32): not in the lists, so they are named in words. */
  private readonly skipped = toSignal(
    toObservable(this.season).pipe(
      switchMap(season =>
        this.service
          .skipped(Number(season))
          // The list of games does not wait for it and does not fail with it
          .pipe(
            startWith([]),
            catchError(() => of([])),
          ),
      ),
    ),
    { initialValue: [] as SkippedWeek[] },
  );
  protected readonly skippedLines = computed(() =>
    this.skipped().flatMap(({ season, number, reason }) => {
      const day = saturdaysOfSeason(season)[number - 1];
      return day ? [{ number, date: dayText(utcDay(day)), reason }] : [];
    }),
  );

  /** The filters offer choices: an MVP of the loaded games, a medal from S26/27 (S10.102). */
  private readonly baseFields: FilterField[] = [
    {
      key: 'number',
      get label() {
        return GAMES_TEXTS().game;
      },
      type: 'number',
    },
    {
      key: 'goals',
      get label() {
        return GAMES_TEXTS().filters.goals;
      },
      type: 'number',
    },
    {
      key: 'captain',
      get label() {
        return GAMES_TEXTS().filters.captain;
      },
      type: 'choice',
      options: () => this.captainOptions(),
    },
    {
      key: 'result',
      get label() {
        return GAMES_TEXTS().filters.result;
      },
      type: 'choice',
      options: RESULTS,
      nameOf: key => GAMES_TEXTS().results[key as Closeness],
    },
    {
      key: 'mvp',
      label: 'MVP',
      type: 'choice',
      options: () => this.mvpOptions(),
    },
  ];
  private readonly withoutMedals = new TableQuery(this.baseFields, {
    key: 'number',
    dir: 'desc',
  });
  private readonly withMedals = new TableQuery(
    [
      ...this.baseFields,
      {
        key: 'medals',
        get label() {
          return GAMES_TEXTS().filters.medal;
        },
        type: 'choice',
        options: MEDALS,
        nameOf: place => LEAGUE_TEXTS().medals[Number(place) as MvpPlace],
      },
    ],
    { key: 'number', dir: 'desc' },
  );
  protected readonly tq = computed(() =>
    Number(this.season()) >= MEDALS_SINCE
      ? this.withMedals
      : this.withoutMedals,
  );

  /**
   * Only published games leave the admin area: a draft is the staff's work in progress,
   * shown only to them when they tick Drafts (S10.30).
   */
  protected readonly published = computed(() => this.cards(this.feed.items()));
  /** The view Goals is of the league (S10.228). */
  protected readonly leagueOnly = computed(() =>
    this.published().filter(g => !friendlyDay(g.number)),
  );
  /** The whole season, oldest first; the store has it for the ribbon too. */
  protected readonly whole = computed(() => {
    const all = this.cards(this.store.gamesEntities());
    // The whole season did not come: what the list has is better than nothing
    return (all.length ? all : [...this.leagueOnly()]).sort(
      (a, b) => a.number - b.number,
    );
  });
  protected readonly wholeLoading = steadyLoading(this.store.loading);
  /** Only the views with pictures ask for them (S15.21). */
  protected readonly covers = injectCovers(
    computed(() => {
      if (!this.features.isOn('FF_PUBLIC_GAMES_COVERS')) return [];
      const shown = this.shown();
      if (shown === 'posters') return this.published().map(g => g.id);
      return shown === 'season' ? this.whole().map(g => g.id) : [];
    }),
    this.showDrafts,
  );

  private cards(games: readonly IGameDTO[]) {
    const names = this.names();
    return games
      .filter(
        g =>
          g.status === EnumGameStatus.Published ||
          (this.showDrafts() && isUnpublished(g.status)),
      )
      .map(g => gameCard(g, names))
      .map(g => (this.withUpsets() ? g : { ...g, upset: null }));
  }

  private readonly mvpOptions = computed(() =>
    namesOf(this.list().flatMap(g => g.mvp)),
  );
  private readonly captainOptions = computed(() =>
    namesOf(this.list().flatMap(g => g.captain)),
  );

  private readonly list = computed(() =>
    this.published().map(g => ({
      // To sort by; the row is named by `no`
      number: placeInSeason(g.number),
      no: g.number,
      season: g.season,
      date: g.date,
      a: g.score[0],
      b: g.score[1],
      ts: g.ts,
      goals: g.score[0] + g.score[1],
      captain: g.sides.map(side => side.name),
      result: resultOf(g.score),
      mvps: g.mvps,
      mvp: g.mvps.map(m => m.name),
      medals: g.mvps.flatMap(m => (m.place ? String(m.place) : [])),
      draft: g.draft,
      upset: g.upset,
    })),
  );
  protected readonly rows = computed(() => this.tq().apply(this.list()));
}

const namesOf = (names: readonly string[]) => [...new Set(names)].sort(byName);

/** How close the game was, for the ready filter (S10.189). */
const RESULTS = ['draw', 'one', 'more'] as const;
type Closeness = (typeof RESULTS)[number];

const resultOf = ([a, b]: readonly [number, number]): Closeness =>
  a === b ? 'draw' : Math.abs(a - b) === 1 ? 'one' : 'more';

const MEDALS = ['1', '2', '3'] as const;

/** MVP medals are given from the season S26/27 (S10.101). */
const MEDALS_SINCE = 2027;
