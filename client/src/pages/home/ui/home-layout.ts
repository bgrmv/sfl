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
  captainRows,
  gamesToActivity,
  rankingRows,
  type PlayerLike,
} from '@entities/player';
import { GameCoverComponent, injectCoversState } from '@entities/media';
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
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { HOME_TEXTS } from '../i18n';
import { percentText } from '@shared/i18n';

interface Around {
  /** The season before: who captained lately, and the last game while the new one has none. */
  before: IGameDTO[];
  entrants: Omit<TournamentEntrants, 'season'>;
  skipped: SkippedWeek[];
}
const NOBODY = { playerIds: [], calendar: [] };

/**
 * Home by what people come for (S10.199, `FF_PUBLIC_HOME_LAYOUT`): the last game, the captains of the
 * next Saturday, the season, who leads, the games before. Only what the league has recorded.
 */
@Component({
  selector: 'sfl-home-layout',
  imports: [
    CaptainsNextComponent,
    GameCoverComponent,
    HomeLastGameComponent,
    HomeSeasonStripComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.waits]': '!ready()' },
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sfl-gap-lg);
    }
    /* The last game and its photo would push them down before the eyes (S10.232) */
    :host(.waits) > :not(sfl-home-last-game) {
      visibility: hidden;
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
      align-content: start;
      height: 100%;
      box-sizing: border-box;
      padding: 14px 16px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      text-decoration: none;
    }
    .before sfl-game-cover {
      margin: -14px -16px 2px;
      border-radius: var(--sfl-radius) var(--sfl-radius) 0 0;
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
      .before sfl-game-cover {
        --cover-ratio: 4 / 3;
        margin: -10px -12px 2px;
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
      [game]="ready() ? last() : null"
      [cover]="covers().get(last()?.id ?? '')"
      [loading]="!ready()"
      [failed]="failed()"
    />

    <sfl-captains-next
      [title]="t().next.title(nextDay())"
      [stage]="stage()"
      [duel]="duel()"
    >
      <a
        more
        *sflPage="'/captains'"
        class="k-link k-small more"
        routerLink="/captains"
      >
        {{ t().next.link }}
      </a>
      @if (!duel()) {
        <p class="k-small k-muted">
          @if (skippedNext(); as s) {
            {{ t().next.skipped }}{{ s.reason ? ': ' + s.reason : '' }}.
          } @else {
            {{ t().next.empty }}
          }
        </p>
      }
    </sfl-captains-next>

    <sfl-card
      [title]="t().season.title(seasonName(), strip().played, strip().total)"
      link="/games"
      [linkLabel]="t().season.link"
    >
      <sfl-home-season-strip [strip]="strip()" />
    </sfl-card>

    <div class="lists">
      <sfl-card
        [title]="t().top.title"
        link="/stats"
        [linkLabel]="t().top.link"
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
                  <sfl-person-name
                    [of]="p.id"
                    [text]="p.name"
                  />
                </a>
                &ngsp;
                <div class="k-small k-muted">
                  {{ league().goals(p.goals) }},
                  {{ league().assists(p.assists) }}
                </div>
              </span>
              <span class="big points">{{ p.pts }}</span>
            </li>
          } @empty {
            <li class="k-muted">{{ empty(t().top.empty) }}</li>
          }
        </ul>
      </sfl-card>

      <sfl-card
        [title]="t().runs.title"
        link="/players"
        [linkLabel]="t().runs.link"
      >
        <ul class="k-list">
          @for (r of runs(); track r.id) {
            <li class="row">
              <span class="k-grow">
                <a
                  class="k-link"
                  [routerLink]="['/players', r.id] | sflPage"
                >
                  <sfl-person-name
                    [of]="r.id"
                    [text]="r.name"
                  />
                </a>
                &ngsp;
                <div class="k-small k-muted">{{ t().runs.wins(r.wins) }}</div>
              </span>
              <sfl-form-dots [form]="'W'.repeat(r.wins > 5 ? 5 : r.wins)" />
            </li>
          } @empty {
            <li class="k-muted">
              {{ empty(t().runs.empty) }}
            </li>
          }
        </ul>
      </sfl-card>

      <sfl-card
        [title]="t().captains.title"
        link="/captains"
        [linkLabel]="t().captains.link"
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
                  <sfl-person-name
                    [of]="c.id"
                    [text]="c.name"
                  />
                </a>
                &ngsp;
                <div class="k-small k-muted">
                  {{ t().captains.record(c.w, c.d, c.l) }}
                </div>
              </span>
              <span class="big">{{ percent(c.rate / 100) }}</span>
            </li>
          } @empty {
            <li class="k-muted">{{ empty(t().captains.empty) }}</li>
          }
        </ul>
        @if (someNew()) {
          <p class="k-hint">{{ t().captains.few }}</p>
        }
      </sfl-card>
    </div>

    @if (before().length) {
      <sfl-section
        [title]="t().before.title"
        link="/games"
        [linkLabel]="t().before.link"
      >
        <ul class="before">
          @for (g of before(); track g.season + '-' + g.number) {
            <li>
              <a [routerLink]="g.link | sflPage">
                @if (covers().get(g.id); as c) {
                  <sfl-game-cover [cover]="c" />
                }
                <span class="k-small k-muted">
                  {{ league().game(g.number) }} · {{ g.date }}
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
                    <span>
                      <sfl-person-name
                        [of]="s.captainId"
                        [text]="s.name"
                      />
                    </span>
                    &ngsp;
                    <b>{{ s.score }}</b>
                  </span>
                }
                @if (g.mvps[0]; as m) {
                  <span class="medal">
                    @if (m.place) {
                      <sfl-mvp-medal [place]="m.place" />
                    }
                    <sfl-person-name
                      [of]="m.id"
                      [text]="m.name"
                    />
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
  protected readonly t = HOME_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  protected readonly percent = percentText;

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

  private readonly real = computed(() =>
    this.games().filter(g => g.status !== EnumGameStatus.Furture),
  );
  private readonly newest = computed(() =>
    lastGames(
      [...(this.around()?.before ?? []), ...this.real()],
      new Map(this.players().map(p => [p.id, p.displayName])),
    ),
  );
  /** The season before answers later: its game must not flash as the last one. */
  protected readonly last = computed(() =>
    this.loading() || this.failed() ? null : (this.newest()[0] ?? null),
  );
  protected readonly before = computed(() =>
    this.last() ? this.newest().slice(1) : [],
  );
  private readonly coversOn = computed(() =>
    this.features.isOn('FF_PUBLIC_HOME_COVERS'),
  );
  private readonly coverState = injectCoversState(
    computed(() => (this.coversOn() ? this.newest().map(g => g.id) : [])),
  );
  protected readonly covers = this.coverState.covers;

  /** The top of the page has its final height: only then the blocks under it are seen. */
  protected readonly ready = computed(() => {
    if (this.failed()) return true;
    if (this.loading() || !this.around()) return false;
    const last = this.last();
    return !last || !this.coversOn() || this.coverState.answered().has(last.id);
  });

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
  protected readonly nextDay = computed(() =>
    dayText(nextSaturday(new Date())),
  );
  private readonly tournament = computed(() => {
    const around = this.around();
    if (
      !around ||
      this.loading() ||
      !this.players().length ||
      !this.features.isOn('FF_PUBLIC_CAPTAINS_TOURNAMENT')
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
    const { next } = HOME_TEXTS();
    return t.stage === 'regular'
      ? next.regular(t.regularPlayed + 1, t.regularGames)
      : t.stage === 'playoff'
        ? next.playoff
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

  protected empty(text: string): string {
    return this.players().length ? text : this.t().loading;
  }
}
