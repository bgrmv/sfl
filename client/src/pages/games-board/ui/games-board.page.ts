import { steadyLoading } from '@shared/ui/kit';
import { seasonLabel, seasonOf } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { boardQuery, parseBoardQuery } from '../model/board-query';
import { TableQuery } from '@shared/lib/table-query';
import { format } from 'date-fns';
import {
  EnumGameStatus,
  GameService,
  GamesStore,
  seasonRibbon,
} from '@entities/game';
import { PlayersService, PlayersStore } from '@entities/player';
import { KIT } from '@shared/ui/kit';

/**
 * Games list of the design. LIVE (FF_GAMES_LIST): published games of the season from
 * GamesStore. No status and no editing here: drafts live in the admin area (S10.102).
 */
@Component({
  selector: 'sfl-games-board-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
            [options]="seasons"
            [value]="season()"
            (changed)="season.set($event)"
          />
        </div>
        <sfl-season-ribbon
          *sflFeature="'FF_DESIGN_SEASON_RIBBON'"
          [cells]="ribbon()"
          [label]="'Saturdays of season ' + season()"
        />
        <sfl-filter-bar [query]="tq" />
        @if (loading()) {
          <sfl-state
            kind="loading"
            title="Loading games…"
            [rows]="6"
            [columns]="skeletonColumns"
          />
        } @else if (!published().length) {
          <sfl-state
            icon="games"
            title="No games yet"
            [text]="
              'Games of ' +
              seasonName() +
              ' appear here once they are published.'
            "
          />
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
              (click)="tq.clear()"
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
                    [query]="tq"
                  >
                    Game
                  </th>
                  <th
                    sflSortKey="ts"
                    [query]="tq"
                  >
                    Date
                  </th>
                  <th
                    sflSortKey="goals"
                    [query]="tq"
                    class="r"
                  >
                    Score
                  </th>
                  <th
                    sflSortKey="mvp"
                    [query]="tq"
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
                        [routerLink]="['/games/details', g.season, g.number]"
                      >
                        Game {{ g.number }}
                      </a>
                    </td>
                    <td class="k-muted">{{ g.date }}</td>
                    <td class="r">
                      <b class="k-num">{{ g.a }} : {{ g.b }}</b>
                    </td>
                    <td>{{ g.mvp }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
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
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseBoardQuery(
    {
      season: this.route.snapshot.queryParamMap.get('season'),
    },
    this.seasons,
  );
  protected readonly season = signal(this.initial.season);
  protected readonly seasonName = computed(() =>
    seasonLabel(Number(this.season())),
  );
  protected readonly loading = steadyLoading(this.store.loading);
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = ['Game', 'Date', 'Score:num', 'MVP'];

  constructor() {
    effect(() => {
      this.store.initGamesStore({ season: Number(this.season()) });
    });
    // The choice is in the address: a link and the back button keep it
    effect(() => {
      void this.router.navigate([], {
        queryParams: boardQuery(this.season(), this.seasons[0]),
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
            g.status === EnumGameStatus.Skipped,
        ),
      Number(this.season()),
      new Date(),
      id => this.nicks().get(id),
    ),
  );

  protected readonly tq = new TableQuery(
    [
      { key: 'number', label: 'Game', type: 'number' },
      { key: 'goals', label: 'Total goals', type: 'number' },
      { key: 'mvp', label: 'MVP', type: 'text' },
    ],
    { key: 'number', dir: 'desc' },
  );

  /** Only published games leave the admin area: a draft is the staff's work in progress. */
  protected readonly published = computed(() =>
    this.store
      .gamesEntities()
      .filter(g => g.status === EnumGameStatus.Published),
  );

  protected readonly rows = computed(() => {
    const names = this.nicks();
    const list = this.published().map(g => ({
      number: g.number,
      season: g.season,
      date: format(g.playedAt, 'd MMM yyyy'),
      a: g.metadata?.scoreFirstDraft ?? 0,
      b: g.metadata?.scoreSecondDraft ?? 0,
      ts: g.playedAt.getTime(),
      goals:
        (g.metadata?.scoreFirstDraft ?? 0) +
        (g.metadata?.scoreSecondDraft ?? 0),
      mvp: mvpNames(g.metadata?.mvpListIds, names) || '–',
    }));
    return this.tq.apply(list);
  });
}

function mvpNames(ids: unknown, names: Map<string, string>): string {
  return ((ids ?? []) as string[])
    .map(id => names.get(id))
    .filter(Boolean)
    .join(', ');
}
