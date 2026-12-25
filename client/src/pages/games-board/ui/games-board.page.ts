import {
  PreferencesStore,
  openingSeason,
} from '@shared/store/preferences.store';
import { steadyLoading } from '@shared/ui/kit';
import { seasonLabel, seasonOf } from '@sfl/domain';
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
import { MVP_MEDAL_NAMES, type MvpPlace } from '@sfl/schemas';
import { GamesFeed } from '../model/games-feed';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { boardQuery, parseBoardQuery } from '../model/board-query';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf } from '@shared/lib/season-label';
import { TableQuery, type FilterField } from '@shared/lib/table-query';
import {
  EnumGameStatus,
  GAMES_PORTION,
  GameService,
  GamesStore,
  seasonRibbon,
  type IGameDTO,
} from '@entities/game';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';
import { dayText } from '@shared/lib/dates';

/**
 * Games list of the design. LIVE (FF_GAMES_LIST): published games of the season, newest first,
 * in portions of 10 as the reader scrolls (`GamesFeed`, S10.102); the ribbon of the season
 * reads the whole season (GamesStore). No status and no editing here: drafts live in the
 * admin area, and the staff may tick Drafts to see them here too (S10.30). The filters work on the games loaded so far.
 */
@Component({
  selector: 'sfl-games-board-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The day and the month stay on one line on a phone (S10.175) */
    .date {
      min-width: 124px;
    }
    .feed-end {
      justify-content: center;
      min-height: 40px;
      margin-top: var(--sfl-gap);
    }
    /* A name and its medal stay together (S10.165) */
    .mvp {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-right: 12px;
    }
  `,
  providers: [GameService, GamesStore, PlayersService, PlayersStore],
  template: `
    <div class="k-page k-page--narrow k-compact">
      <sfl-page-head
        title="Games"
        lead="Published games of the season, newest first."
      />

      <sfl-card
        *sflFeature="'FF_GAMES_LIST'"
        flag="FF_GAMES_LIST"
      >
        <div class="k-row">
          <span class="k-label">Season</span>
          <sfl-segmented
            label="Season"
            [options]="seasonNames"
            [value]="seasonName()"
            (changed)="pickSeason(seasonKeyOf($event))"
          />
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
              Drafts
            </label>
          }
        </div>
        <sfl-season-ribbon
          *sflFeature="'FF_DESIGN_SEASON_RIBBON'"
          [cells]="ribbon()"
          [label]="'Saturdays of ' + seasonName()"
        />
        <sfl-filter-bar [query]="tq()" />
        @if (loading()) {
          <sfl-state
            kind="loading"
            title="Loading games…"
            [rows]="6"
            [columns]="skeletonColumns"
          />
        } @else if (feed.error() && !published().length) {
          <!-- A failed answer is not an empty season: the line with «Try again» is below -->
        } @else if (!published().length) {
          <sfl-state
            icon="games"
            [title]="current() ? 'No games yet' : 'No games in this season'"
            [text]="
              current()
                ? 'Games of ' +
                  seasonName() +
                  ' appear here once they are published. ' +
                  nextSaturday
                : 'No game of ' + seasonName() + ' was published.'
            "
          >
            <button
              sflBtn
              size="sm"
              type="button"
              (click)="pickSeason(current() ? seasons[1] : seasons[0])"
            >
              Show {{ current() ? seasonNames[1] : seasonNames[0] }}
            </button>
          </sfl-state>
        } @else if (!rows().length) {
          <sfl-state
            icon="search"
            title="No games match"
            text="No published game of the season fits these filters."
          >
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="tq().clear()"
            >
              Clear filters
            </button>
          </sfl-state>
        } @else {
          <div class="k-scroll">
            <table class="k-table">
              <caption class="k-visually-hidden">Games of the season</caption>
              <thead>
                <tr>
                  <th
                    sflSortKey="number"
                    [query]="tq()"
                  >
                    Game
                  </th>
                  <th
                    sflSortKey="ts"
                    [query]="tq()"
                  >
                    Date
                  </th>
                  <th
                    sflSortKey="goals"
                    [query]="tq()"
                    class="r"
                  >
                    Score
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
                          ['/games/details', g.season, g.number] | sflPage
                        "
                      >
                        Game {{ g.number }}
                      </a>
                      @if (g.draft) {
                        <sfl-badge tone="outline">Draft</sfl-badge>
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
                          {{ m.name + (m.place || last ? '' : ',') }}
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
          data-feed-end
        >
          @if (feed.error()) {
            <span class="k-small k-muted">The games did not load.</span>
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
                feed.loading()
                  ? 'Loading…'
                  : feed.error()
                    ? 'Try again'
                    : 'Show more games'
              }}
            </button>
          } @else if (feed.done() && published().length > portion) {
            <span class="k-small k-muted">
              All games of the season are here.
            </span>
          }
        </div>
      </sfl-card>
    </div>
  `,
})
export class GamesBoardPageComponent {
  private readonly store = inject(GamesStore);
  private readonly players = inject(PlayersStore);
  private readonly nicks = computed(
    () => new Map(this.players.playersEntities().map(p => [p.id, p.nickname])),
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
  protected readonly seasonKeyOf = seasonKeyOf;
  protected readonly nextSaturday = nextSaturdayText(new Date());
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
  private readonly service = inject(GameService);
  private readonly auth = inject(AuthService);
  /** The drafts are for those who confirm games: a preview of the list (S10.30). */
  protected readonly canDrafts = computed(() => this.auth.can('games.confirm'));
  protected readonly drafts = signal(this.initial.drafts);
  protected readonly showDrafts = computed(
    () => this.canDrafts() && this.drafts(),
  );
  protected readonly portion = GAMES_PORTION;
  protected readonly feed = new GamesFeed<IGameDTO>(
    (season, offset) =>
      this.showDrafts()
        ? this.service.findPublished(season, offset, GAMES_PORTION, true)
        : this.service.findPublished(season, offset),
    GAMES_PORTION,
  );
  protected readonly loading = steadyLoading(this.feed.first);
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = ['Game', 'Date', 'Score:num', 'MVP'];

  constructor() {
    effect(() => {
      const season = Number(this.season());
      // The ribbon wants the whole season; the list comes in portions
      this.store.initGamesStore({ season });
      this.feed.open(season, this.showDrafts() ? 'drafts' : '');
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
      id => this.nicks().get(id),
    ),
  );

  /** The filters offer choices: an MVP of the loaded games, a medal from S26/27 (S10.102). */
  private readonly baseFields: FilterField[] = [
    { key: 'number', label: 'Game', type: 'number' },
    { key: 'goals', label: 'Total goals', type: 'number' },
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
        label: 'Medal',
        type: 'choice',
        options: Object.values(MVP_MEDAL_NAMES),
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
  protected readonly published = computed(() =>
    this.feed
      .items()
      .filter(
        g =>
          g.status === EnumGameStatus.Published ||
          (this.showDrafts() && isUnpublished(g.status)),
      ),
  );
  private readonly mvpOptions = computed(() =>
    [...new Set(this.list().flatMap(g => g.mvp))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );

  private readonly list = computed(() => {
    const names = this.nicks();
    return this.published().map(g => {
      const mvps = mvpsOf(g, names);
      return {
        number: g.number,
        season: g.season,
        date: dayText(g.playedAt),
        a: g.metadata?.scoreFirstDraft ?? 0,
        b: g.metadata?.scoreSecondDraft ?? 0,
        ts: g.playedAt.getTime(),
        goals:
          (g.metadata?.scoreFirstDraft ?? 0) +
          (g.metadata?.scoreSecondDraft ?? 0),
        mvps,
        mvp: mvps.map(m => m.name),
        medals: mvps.flatMap(m => m.medal ?? []),
        draft: isUnpublished(g.status),
      };
    });
  });
  protected readonly rows = computed(() => this.tq().apply(this.list()));
}

/** MVP medals are given from the season S26/27 (S10.101). */
const MEDALS_SINCE = 2027;

/** The MVPs of a game, each with their own medal, gold first (S10.165). */
function mvpsOf(g: IGameDTO, names: Map<string, string>) {
  const places = new Map(
    (g.statistics ?? []).map(s => [
      s.playerId,
      s.mvpPlace as MvpPlace | null | undefined,
    ]),
  );
  return ((g.metadata?.mvpListIds ?? []) as string[])
    .flatMap(id => {
      const name = names.get(id);
      return name ? [{ name, place: places.get(id) ?? null }] : [];
    })
    .sort((a, b) => (a.place ?? 9) - (b.place ?? 9))
    .map(({ name, place }) => ({
      name,
      place,
      medal: place ? MVP_MEDAL_NAMES[place] : null,
    }));
}

/** A draft or a game on review (S10.142): the staff see both with the mark Draft. */
function isUnpublished(status: string) {
  return status === EnumGameStatus.Draft || status === EnumGameStatus.Review;
}
