import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { leagueActivity, seasonLabel } from '@sfl/domain';
import type { SkippedWeek, TournamentEntrants } from '@sfl/schemas';
import {
  EnumGameStatus,
  GameService,
  seasonRibbon,
  type IGameDTO,
} from '@entities/game';
import {
  PlayersService,
  allSeasons,
  callName,
  captainRows,
  gamesToActivity,
  rankingRows,
  type PlayerLike,
} from '@entities/player';
import {
  CaptainsNextComponent,
  nextDuel,
  tournamentView,
} from '@features/captains-next';
import { dayText } from '@shared/lib/dates';
import { nextSaturday } from '@shared/lib/dates/saturdays';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { lastGames, seasonStrip, winRuns } from '../model/home-view';
import { HomeLastGameComponent } from './home-last-game';
import { HomeSeasonStripComponent } from './home-season-strip';

interface Around {
  /** The season before: who captained lately, and the last game while the new one has none. */
  before: IGameDTO[];
  entrants: Omit<TournamentEntrants, 'season'>;
  skipped: SkippedWeek[];
}
const NOBODY = { playerIds: [], calendar: [] };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Home by what people come for (S10.199, `FF_HOME_LAYOUT`): the last game, the captains of the
 * next Saturday, the season, who leads, the games before. Only what the league has recorded.
 */
@Component({
  selector: 'sfl-home-layout',
  imports: [
    CaptainsNextComponent,
    HomeLastGameComponent,
    HomeSeasonStripComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sfl-gap-lg);
    }
    .lists {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
      gap: var(--sfl-gap-lg);
    }
    .row {
      flex-wrap: nowrap;
    }
    .rank {
      flex: none;
      width: 20px;
      font: 600 18px var(--sfl-font-head);
      color: var(--sfl-muted);
    }
    .big {
      font: 700 24px var(--sfl-font-head);
    }
    .points {
      color: var(--sfl-accent);
    }
    .more {
      margin-left: auto;
    }
    .before {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .before a {
      display: grid;
      gap: 8px;
      height: 100%;
      box-sizing: border-box;
      padding: 14px 16px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      text-decoration: none;
    }
    .before a[href]:hover {
      border-color: var(--sfl-accent);
    }
    .side {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .side b {
      margin-left: auto;
      font: 700 24px/1 var(--sfl-font-head);
    }
    .dot {
      flex: none;
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }
    .lost {
      color: var(--sfl-muted);
    }
    .medal {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--sfl-fs-sm);
    }
    /* A phone: two games in a row, the name of the captain without "Team" */
    @media (max-width: 720px) {
      .before {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .before a {
        padding: 10px 12px;
      }
      .side,
      .medal {
        overflow-wrap: anywhere;
        font-size: var(--sfl-fs-xs);
      }
    }
  `,
  template: `
    <sfl-home-last-game
      [game]="last()"
      [loading]="loading() || !around()"
      [failed]="failed()"
    />

    <sfl-captains-next
      [title]="'Next Saturday · ' + nextDay"
      [stage]="stage()"
      [duel]="duel()"
    >
      <a
        more
        *sflPage="'/captains'"
        class="k-link k-small more"
        routerLink="/captains"
      >
        Captains
      </a>
      @if (!duel()) {
        <p class="k-small k-muted">
          @if (skippedNext(); as s) {
            No game this Saturday{{ s.reason ? ': ' + s.reason : '' }}.
          } @else {
            The two captains of the Saturday will be here when the captains
            tournament has a pair to suggest.
          }
        </p>
      }
    </sfl-captains-next>

    <sfl-card
      [title]="
        seasonName() +
        ': ' +
        strip().played +
        ' of ' +
        strip().total +
        ' Saturdays'
      "
      link="/games"
      linkLabel="All games"
    >
      <sfl-home-season-strip [strip]="strip()" />
    </sfl-card>

    <div class="lists">
      <sfl-card
        title="Top of the season"
        link="/stats"
        linkLabel="Statistics"
      >
        @if (key(); as k) {
          <sfl-system-switch [season]="k" />
        }
        <ul class="k-list">
          @for (p of top(); track p.id) {
            <li class="row">
              <span class="rank">{{ p.rank }}</span>
              <span class="k-grow">
                <a
                  class="k-link"
                  [routerLink]="['/players', p.id] | sflPage"
                >
                  {{ p.name }}
                </a>
                <div class="k-small k-muted">
                  {{ plural(p.goals, 'goal') }},
                  {{ plural(p.assists, 'assist') }}
                </div>
              </span>
              <span class="big points">{{ p.pts }}</span>
            </li>
          } @empty {
            <li class="k-muted">{{ empty('The five with most points') }}</li>
          }
        </ul>
      </sfl-card>

      <sfl-card
        title="On a run"
        link="/players"
        linkLabel="Players"
      >
        <ul class="k-list">
          @for (r of runs(); track r.id) {
            <li class="row">
              <span class="k-grow">
                <a
                  class="k-link"
                  [routerLink]="['/players', r.id] | sflPage"
                >
                  {{ r.name }}
                </a>
                <div class="k-small k-muted">{{ r.wins }} wins in a row</div>
              </span>
              <sfl-form-dots [form]="'W'.repeat(r.wins > 5 ? 5 : r.wins)" />
            </li>
          } @empty {
            <li class="k-muted">
              {{ empty('Who won two games in a row or more') }}
            </li>
          }
        </ul>
      </sfl-card>

      <sfl-card
        title="Captains"
        link="/captains"
        linkLabel="Captains"
      >
        <ul class="k-list">
          @for (c of captains(); track c.id) {
            <li class="row">
              <span class="rank">{{ c.enough ? c.rank : '–' }}</span>
              <span class="k-grow">
                <a
                  class="k-link"
                  [routerLink]="['/players', c.id] | sflPage"
                >
                  {{ c.name }}
                </a>
                <div class="k-small k-muted">
                  {{ c.w }} won, {{ c.d }} drawn, {{ c.l }} lost
                </div>
              </span>
              <span class="big">{{ c.rate }}%</span>
            </li>
          } @empty {
            <li class="k-muted">{{ empty('Who wins more as captain') }}</li>
          }
        </ul>
        @if (someNew()) {
          <p class="k-hint">– led fewer than 5 games, no place yet</p>
        }
      </sfl-card>
    </div>

    @if (before().length) {
      <sfl-section
        title="Games before it"
        link="/games"
        linkLabel="All games"
      >
        <ul class="before">
          @for (g of before(); track g.season + '-' + g.number) {
            <li>
              <a [routerLink]="g.link | sflPage">
                <span class="k-small k-muted">
                  Game {{ g.number }} · {{ g.date }}
                </span>
                @for (s of g.sides; track $index) {
                  <span
                    class="side"
                    [class.lost]="g.winner !== null && g.winner !== $index"
                  >
                    <span
                      class="dot"
                      [style.background]="s.color"
                    ></span>
                    <span>{{ s.name }}</span>
                    <b>{{ s.score }}</b>
                  </span>
                }
                @if (g.mvps[0]; as m) {
                  <span class="medal">
                    @if (m.place) {
                      <sfl-mvp-medal [place]="m.place" />
                    }
                    {{ m.name }}
                  </span>
                }
              </a>
            </li>
          }
        </ul>
      </sfl-section>
    }
  `,
})
export class HomeLayoutComponent {
  /** The games of the season that goes on, from the store of the page. */
  readonly games = input.required<readonly IGameDTO[]>();
  readonly players = input.required<readonly PlayerLike[]>();
  readonly season = input.required<number>();
  readonly today = input.required<Date>();
  readonly loading = input(false);
  readonly failed = input(false);

  private readonly gameApi = inject(GameService);
  private readonly playersApi = inject(PlayersService);
  private readonly features = inject(FeatureService);
  private readonly chosen = inject(RatingSystemStore).system;
  protected readonly plural = plural;

  /** Without it Home still opens: every part is worth showing alone. */
  protected readonly around = signal<Around | null>(null);

  constructor() {
    effect(onCleanup => {
      const season = this.season();
      const or = <T>(value: T) => catchError(() => of(value));
      const sub = forkJoin({
        before: this.gameApi.find({ season: season - 1 }).pipe(or([])),
        entrants: this.playersApi.tournamentEntrants(season).pipe(or(NOBODY)),
        skipped: this.gameApi.skipped(season).pipe(or([])),
      }).subscribe(a => this.around.set(a as Around));
      onCleanup(() => sub.unsubscribe());
    });
  }

  private readonly teamNames = computed(
    () => new Map(this.players().map(p => [p.id, callName(p)])),
  );
  private readonly real = computed(() =>
    this.games().filter(g => g.status !== EnumGameStatus.Furture),
  );
  private readonly newest = computed(() =>
    lastGames(
      [...(this.around()?.before ?? []), ...this.real()],
      this.teamNames(),
    ),
  );
  /** The season before answers later: its game must not flash as the last one. */
  protected readonly last = computed(() =>
    this.loading() || this.failed() ? null : (this.newest()[0] ?? null),
  );
  protected readonly before = computed(() =>
    this.last() ? this.newest().slice(1) : [],
  );

  // ---- the season
  protected readonly seasonName = computed(() => seasonLabel(this.season()));
  protected readonly strip = computed(() =>
    seasonStrip(
      seasonRibbon(
        this.real(),
        this.season(),
        this.today(),
        undefined,
        this.around()?.skipped.map(w => w.number),
      ),
    ),
  );

  // ---- the next Saturday
  protected readonly nextDay = dayText(nextSaturday(new Date()));
  private readonly tournament = computed(() => {
    const around = this.around();
    if (
      !around ||
      this.loading() ||
      !this.players().length ||
      !this.features.isOn('FF_CAPTAINS_TOURNAMENT')
    )
      return null;
    const games = this.real();
    return tournamentView({
      games,
      recentCaptains: leagueActivity(
        gamesToActivity([...around.before, ...games]),
        this.today(),
      ).recentCaptains,
      players: this.players(),
      current: true,
      calendar: around.entrants.calendar,
      entrants: around.entrants.playerIds,
    });
  });
  /** The next Saturday as the organizer closed it (S10.32). */
  protected readonly skippedNext = computed(() => {
    const next = this.strip().cells.findIndex(c => c.mark === 'next');
    return next < 0
      ? this.around()?.skipped.find(w => w.number === this.nextNumber())
      : undefined;
  });
  private readonly nextNumber = computed(
    () =>
      seasonRibbon(this.real(), this.season(), this.today()).find(
        c => c.state === 'next',
      )?.number,
  );
  protected readonly duel = computed(() => {
    const t = this.tournament();
    if (!t || this.skippedNext()) return null;
    const numbers = new Map(this.players().map(p => [p.id, p.number ?? null]));
    return nextDuel(
      t.pairs,
      t.met,
      this.captainsAll(),
      id => numbers.get(id) ?? null,
    );
  });
  protected readonly stage = computed(() => {
    const t = this.tournament();
    if (!t || !this.duel()) return '';
    return t.stage === 'regular'
      ? `Game ${t.regularPlayed + 1} of ${t.regularGames} of the regular stage`
      : t.stage === 'playoff'
        ? 'Play-off'
        : '';
  });

  // ---- who leads: the season that goes on, before its first game the last one with games
  protected readonly key = computed(() => {
    const keys = allSeasons(this.players());
    const now = String(this.season());
    return keys.includes(now) ? now : (keys[0] ?? null);
  });
  private readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key() ?? ''),
  );
  protected readonly top = computed(() => {
    const key = this.key();
    return key
      ? rankingRows(this.players(), key, this.system()).slice(0, 5)
      : [];
  });
  protected readonly runs = computed(() => {
    const key = this.key();
    return key ? winRuns(this.players(), key, this.system()) : [];
  });
  private readonly captainsAll = computed(() => {
    const key = this.key();
    return key ? captainRows(this.players(), key, this.system()) : [];
  });
  protected readonly captains = computed(() => this.captainsAll().slice(0, 5));

  protected readonly someNew = computed(() =>
    this.captains().some(c => !c.enough),
  );

  protected empty(what: string): string {
    return this.players().length
      ? `${what} will be here after the first published games.`
      : 'Loading…';
  }
}
