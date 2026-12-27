import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  rankingRows,
  seasonTotals,
  PlayerChipComponent,
} from '@entities/player';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { catchError, of, switchMap } from 'rxjs';
import { seasonCards } from '../model/season-cards';
import { SeasonCardComponent } from './season-card';

/**
 * Seasons. FF_PUBLIC_SEASONS_CARDS: every season as a card (S10.193). With the flag off, the look before:
 * LIVE (FF_PUBLIC_SEASONS_PAGE): season numbers, top three, awards and the seasons compared come
 * from PlayersStatsStore. DUMMY: yellow against red and the hall of fame (`FF_PUBLIC_SEASONS_FAME`).
 */
@Component({
  selector: 'sfl-seasons-page',
  imports: [PlayerChipComponent, RouterLink, SeasonCardComponent, ...KIT],
  providers: [PlayersService, PlayersStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cards {
      display: grid;
      gap: 16px;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr));
    }
  `,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="Seasons"
        [lead]="
          cardsOn()
            ? 'Every season at a glance: who led it and how it was played.'
            : 'Results, awards and the hall of fame. Only published games count.'
        "
      />
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (!years().length) {
        <sfl-state
          title="No seasons yet"
          [text]="
            'Results and awards appear here after the first published game. ' +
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
      } @else if (cardsOn()) {
        <sfl-system-switch [season]="years()[0]" />
        <div class="cards">
          @for (card of cards(); track card.key) {
            <sfl-season-card [card]="card" />
          }
        </div>
      } @else {
        <sfl-segmented
          label="Season"
          [options]="labels()"
          [value]="current()"
          (changed)="picked.set(keyOf($event))"
        />
        <sfl-system-switch [season]="key()" />
        <ng-container *sflFeature="'FF_PUBLIC_SEASONS_PAGE'">
          <sfl-card
            flag="FF_PUBLIC_SEASONS_PAGE"
            tone="score"
            [title]="'Season ' + current()"
          >
            <p>{{ summary().games }} Saturdays played</p>
            <div class="k-grid-sm">
              <sfl-stat
                label="Goals"
                [value]="summary().goals"
              />
              <sfl-stat
                label="Per game"
                [value]="summary().perGame"
              />
              <sfl-stat
                label="Players"
                [value]="summary().players"
              />
            </div>
          </sfl-card>

          <div class="k-grid">
            <sfl-card
              flag="FF_PUBLIC_SEASONS_PAGE"
              title="Top three"
            >
              <ul class="k-list">
                @for (p of top(); track p.id) {
                  <li>
                    <b
                      class="k-head"
                      style="font-size: 22px; width: 28px"
                    >
                      {{ p.rank }}
                    </b>
                    <sfl-player-chip
                      class="k-grow"
                      [playerId]="p.id"
                      [name]="p.name"
                      [letters]="p.ini"
                      [deceased]="p.deceased"
                      [size]="40"
                    />
                    <span class="k-muted k-small">
                      {{ p.pts }} points · {{ p.days }} days
                    </span>
                  </li>
                }
              </ul>
            </sfl-card>
            <sfl-card
              flag="FF_PUBLIC_SEASONS_PAGE"
              title="Awards of the season"
            >
              <ul class="k-list">
                @for (a of awards(); track a.t) {
                  <li>
                    <sfl-badge tone="accent">{{ a.t }}</sfl-badge>
                    <a
                      class="k-grow"
                      [routerLink]="['/players', a.id] | sflPage"
                    >
                      <sfl-person-name
                        [of]="a.id"
                        [text]="a.name"
                      />
                      &ngsp;
                      @if (a.deceased) {
                        <sfl-memorial-ribbon />
                      }
                    </a>
                    <span class="k-muted k-small">{{ a.v }}</span>
                  </li>
                }
              </ul>
            </sfl-card>
            <sfl-card
              flag="FF_PUBLIC_SEASONS_PAGE"
              title="Seasons compared"
            >
              <div class="k-scroll">
                <table class="k-table">
                  <caption class="k-visually-hidden">Seasons compared</caption>
                  <thead>
                    <tr>
                      <th
                        sflSortKey="year"
                        [query]="tq"
                      >
                        Season
                      </th>
                      <th
                        sflSortKey="g"
                        [query]="tq"
                        class="r"
                      >
                        Games
                      </th>
                      <th
                        sflSortKey="gg"
                        [query]="tq"
                        class="r"
                      >
                        Goals/game
                      </th>
                      <th
                        sflSortKey="w"
                        [query]="tq"
                      >
                        Top player
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (r of sortedCompared(); track r.y) {
                      <tr>
                        <td>{{ r.y }}</td>
                        <td class="r">{{ r.g }}</td>
                        <td class="r">{{ r.gg }}</td>
                        <td>{{ r.w }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </sfl-card>
          </div>
        </ng-container>
      }

      @if (!cardsOn()) {
        <sfl-card
          *sflFeature="'FF_PUBLIC_SEASONS_FAME'"
          flag="FF_PUBLIC_SEASONS_FAME"
          title="Yellow against Red and the hall of fame"
        >
          <!-- DUMMY (FF_PUBLIC_SEASONS_FAME): wins by colour and the records since 1980 are made up -->
          <sfl-split-bar
            [a]="5"
            [b]="5"
            aLabel="Yellow"
            bLabel="Red"
          />
          <p class="k-small k-muted">
            The colour is only a bib: the captains decide who wears which.
          </p>
          <div class="k-grid-sm">
            @for (n of fame; track n.l) {
              <sfl-stat
                [label]="n.l"
                [value]="n.v"
                [sub]="n.s"
              />
            }
          </div>
          <p class="k-hint">
            Records over all seasons since 1980: facts of the early years are
            added by the owner; the numbers here are made up.
          </p>
        </sfl-card>
      }
    </div>
  `,
})
export class SeasonsPageComponent {
  protected readonly nextSaturday = nextSaturdayText(new Date());
  private readonly store = inject(PlayersStatsStore);
  private readonly service = inject(PlayersService);
  private readonly features = inject(FeatureService);
  private readonly chosen = inject(RatingSystemStore).system;
  protected readonly cardsOn = computed(() =>
    this.features.isOn('FF_PUBLIC_SEASONS_CARDS'),
  );
  /** `null`: on its way. Without the answer the cards only lose the bar of the drafts. */
  private readonly drafts = toSignal(
    toObservable(this.cardsOn).pipe(
      switchMap(on =>
        on
          ? this.service.seasonDrafts().pipe(catchError(() => of([])))
          : of([]),
      ),
    ),
    { initialValue: null },
  );
  protected readonly loading = computed(
    () => this.store.loading() || (this.cardsOn() && !this.drafts()),
  );
  protected readonly cards = computed(() =>
    seasonCards(
      this.store.playersEntities(),
      this.drafts() ?? [],
      this.chosen(),
      new Date(),
    ),
  );
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );
  protected readonly picked = signal<string | null>(null);
  protected readonly keyOf = seasonKeyOf;

  protected readonly years = computed(() =>
    allSeasons(this.store.playersEntities()),
  );
  protected readonly labels = computed(() => this.years().map(seasonLabel));
  protected readonly key = computed(() => this.picked() ?? this.years()[0]);
  protected readonly current = computed(() => seasonLabel(this.key()));

  private readonly ranking = computed(() =>
    rankingRows(this.store.playersEntities(), this.key(), this.system()),
  );
  protected readonly top = computed(() => this.ranking().slice(0, 3));
  protected readonly summary = computed(() => {
    const t = seasonTotals(this.store.playersEntities(), this.key());
    return { ...t, perGame: t.games ? (t.goals / t.games).toFixed(1) : '0' };
  });
  protected readonly awards = computed(() => {
    const rows = this.ranking();
    const best = (
      pick: (r: (typeof rows)[number]) => number,
      t: string,
      unit: string,
    ) => {
      const r = rows.slice().sort((a, b) => pick(b) - pick(a))[0];
      return r && pick(r) > 0
        ? [
            {
              t,
              id: r.id,
              name: r.name,
              ini: r.ini,
              deceased: r.deceased,
              v: `${pick(r)} ${unit}`,
            },
          ]
        : [];
    };
    return [
      ...best(r => r.goals, 'Top scorer', 'goals'),
      ...best(r => r.assists, 'Top assister', 'assists'),
      ...best(r => r.mvp, 'Most MVP', 'MVP'),
      ...best(r => r.days, 'Ever present', 'days'),
    ];
  });
  protected readonly compared = computed(() =>
    this.years().map(y => {
      // Each season in its own system: an older one is ancient (S10.127)
      const rows = rankingRows(
        this.store.playersEntities(),
        y,
        systemOfSeason(this.chosen(), y),
      );
      const { games, goals } = seasonTotals(this.store.playersEntities(), y);
      return {
        year: Number(y),
        y: seasonLabel(y),
        g: games,
        gg: games ? Number((goals / games).toFixed(1)) : 0,
        // Equal points share the first place (S10.177)
        w:
          rows
            .filter(r => r.rank === 1)
            .map(r => r.name)
            .join(', ') || '–',
      };
    }),
  );

  protected readonly tq = new TableQuery([]);
  protected readonly sortedCompared = computed(() =>
    this.tq.apply(this.compared()),
  );

  protected readonly fame = [
    { l: 'Most points in a season', v: '58', s: 'Falcon, 2025' },
    { l: 'Longest win streak', v: '11', s: 'Otter, 2024' },
    { l: 'Goals in a game', v: '7', s: 'Wolf, 2019' },
    { l: 'Games in a row', v: '212', s: 'Lynx' },
  ];
}
