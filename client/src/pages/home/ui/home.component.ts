import { teamColorLabel } from '@entities/team';
import { seasonLabel, seasonOf, weeksInSeason } from '@sfl/domain';
import type { MvpPlace } from '@sfl/schemas';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
} from '@angular/core';
import { toSignal, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, timer, switchMap } from 'rxjs';
import {
  GameService,
  GamesStore,
  seasonRibbon,
  textPreview,
} from '@entities/game';
import {
  type MediaNames,
  MediaService,
  PhotoGridComponent,
} from '@entities/media';
import {
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  captainRecord,
  rankingRows,
  seasonMetadata,
  callName,
} from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { COMMENTS, PLAYERS, VOTES } from '@shared/dummy';
import {
  countdown,
  monthCells,
  nextSaturday,
  nextSaturdayText,
} from '@shared/lib/dates/saturdays';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { dayText, monthTitle, weekdayText } from '@shared/lib/dates';
import { BirthdaysCardComponent } from './birthdays-card.component';
import { HomeLayoutComponent } from './home-layout';

/**
 * Home of the "Табло" design. With `FF_HOME_LAYOUT` the blocks people come for stand together
 * (S10.199) and the flags of the blocks they replace are not read. Without it each block has a flag in `@shared/config/feature-flags` (`home.*`).
 * LIVE: next Saturday, last game, season numbers, top of the season, form, mini calendar,
 * captains, latest games, photos, birthdays. DUMMY: captains of the day and RSVP, hot feed, memories,
 * vote, player in focus, comments.
 */
@Component({
  selector: 'sfl-home',
  imports: [
    BirthdaysCardComponent,
    HomeLayoutComponent,
    PhotoGridComponent,
    RouterLink,
    ...KIT,
  ],
  providers: [
    MediaService,
    GameService,
    GamesStore,
    PlayersService,
    PlayersStatsStore,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  private readonly auth = inject(AuthService);
  protected readonly games = inject(GamesStore);
  protected readonly players = inject(PlayersStatsStore);
  readonly signedIn = computed(() => !!this.auth.user());

  protected readonly today = new Date();
  protected readonly season = seasonOf(this.today);
  protected readonly seasonName = seasonLabel(this.season);
  protected readonly nextSaturdayText = nextSaturdayText(this.today);
  protected readonly loading = computed(
    () => this.games.loading() || this.players.loading(),
  );

  constructor() {
    effect(() => this.games.initGamesStore({ season: this.season }));
  }

  // ---- LIVE: next Saturday
  protected readonly nextDate = nextSaturday(this.today);
  protected readonly nextLabel = weekdayText(this.nextDate);
  /** Ticks twice a minute: the flip board shows the time that is left right now. */
  private readonly now = toSignal(
    timer(0, 30_000).pipe(map(() => new Date())),
    { initialValue: this.today },
  );
  protected readonly counter = computed(() => {
    const c = countdown(this.nextDate, this.now());
    const two = (n: number) => String(n).padStart(2, '0');
    return [
      { v: two(c.days), l: 'days' },
      { v: two(c.hours), l: 'hours' },
      { v: two(c.minutes), l: 'min' },
    ];
  });
  protected readonly counterLabel = computed(() => {
    const [d, h, m] = this.counter();
    return `Time left: ${Number(d.v)} days ${Number(h.v)} hours ${Number(m.v)} minutes`;
  });

  protected readonly ribbon = computed(() =>
    seasonRibbon(this.games.gamesEntities(), this.season, this.today, id =>
      this.callNames().get(id),
    ),
  );

  // ---- LIVE: games of the season
  private readonly played = computed(() =>
    this.games
      .gamesEntities()
      .filter(g => g.status === 'published')
      .sort((a, b) => b.number - a.number),
  );
  private readonly names = computed(
    () =>
      new Map(this.players.playersEntities().map(p => [p.id, p.displayName])),
  );
  /** The captains in "Team Gromov". */
  private readonly callNames = computed(
    () => new Map(this.players.playersEntities().map(p => [p.id, callName(p)])),
  );

  protected readonly last = computed(() => {
    const g = this.played()[0];
    if (!g) {
      return null;
    }
    const m = g.metadata ?? {};
    const teamOf = (captain: string) =>
      g.teams.find(
        t => t.id === g.statistics.find(s => s.playerId === captain)?.teamId,
      )?.name ?? '';
    const mvps = ((m.mvpListIds ?? []) as string[])
      .map(id => ({
        id,
        name: this.names().get(id) ?? 'Unknown',
        place: (g.statistics.find(s => s.playerId === id)?.mvpPlace ??
          null) as MvpPlace | null,
      }))
      .sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
    return {
      number: g.number,
      season: g.season,
      date: dayText(g.playedAt),
      a: teamOf(m.captainFirstDraft),
      b: teamOf(m.captainSecondDraft),
      sa: m.scoreFirstDraft ?? 0,
      sb: m.scoreSecondDraft ?? 0,
      mvps,
      story: textPreview(g.description, 160).text,
      heads: m.totalGoalsByHead ?? 0,
      assists: m.totalAssists ?? 0,
      og: m.totalGoalsByOwn ?? 0,
    };
  });

  protected readonly latestGames = computed(() =>
    this.played()
      .slice(0, 5)
      .map(g => ({
        number: g.number,
        season: g.season,
        date: dayText(g.playedAt),
        a: g.metadata?.scoreFirstDraft ?? 0,
        b: g.metadata?.scoreSecondDraft ?? 0,
      })),
  );

  protected readonly ranking = computed(() => {
    const keys = allSeasons(this.players.playersEntities());
    const key = keys.includes(String(this.season))
      ? String(this.season)
      : keys[0];
    return {
      key,
      rows: key
        ? rankingRows(
            this.players.playersEntities(),
            key,
            systemOfSeason(this.chosen(), key),
          )
        : [],
    };
  });
  protected readonly top = computed(() => this.ranking().rows.slice(0, 5));

  protected readonly kpis = computed(() => {
    const done = this.played().slice().reverse();
    const goals = done.map(g => g.metadata?.totalGoals ?? 0);
    const sum = goals.reduce((a, b) => a + b, 0);
    const per = done.length ? (sum / done.length).toFixed(1) : '0';
    const cumulative = goals.map((_, i) =>
      goals.slice(0, i + 1).reduce((a, b) => a + b, 0),
    );
    const rows = this.ranking().rows;
    const gap = rows.length > 1 ? rows[0].pts - rows[1].pts : 0;
    const total = weeksInSeason(this.season);
    const spark = (a: number[]) => (a.length > 1 ? a : [0, ...a, ...a]);
    return [
      {
        l: 'Games played',
        v: `${done.length} / ${total}`,
        s: `${Math.max(0, total - done.length)} Saturdays left`,
        spark: spark(done.map((_, i) => i + 1)),
      },
      {
        l: 'Goals',
        v: String(sum),
        s: `${per} per game`,
        spark: spark(cumulative),
      },
      {
        l: 'Active players',
        v: String(rows.length),
        s: `${this.players.playersEntities().length} in the league`,
        spark: spark(rows.map(r => r.days)),
      },
      {
        l: 'Closest race',
        v: `${gap} pts`,
        s: rows.length > 1 ? `${rows[0].name} and ${rows[1].name}` : '–',
        spark: spark(rows.map(r => r.pts)),
      },
    ];
  });

  protected readonly formBars = computed(() =>
    this.played()
      .slice(0, 12)
      .reverse()
      .map(g => ({
        v: g.metadata?.totalGoals ?? 0,
        win: !g.metadata?.scoreIsDraw,
        label: String(g.number),
      })),
  );
  protected readonly wins = computed(() => {
    const byName = new Map<string, number>();
    for (const g of this.played()) {
      const id = g.metadata?.teamWon as string | null | undefined;
      const team = g.teams.find(t => t.id === id);
      const name = team && teamColorLabel(team.color);
      if (name) {
        byName.set(name, (byName.get(name) ?? 0) + 1);
      }
    }
    const [a, b] = [...byName.entries()];
    return { a: a ?? ['Yellow', 0], b: b ?? ['Red', 0] } as {
      a: [string, number];
      b: [string, number];
    };
  });

  protected readonly month = computed(() =>
    monthCells(
      this.today.getFullYear(),
      this.today.getMonth(),
      this.played().map(g => g.playedAt),
      this.today,
    ),
  );
  protected readonly monthLabel = monthTitle(this.today);

  protected readonly captains = computed(() => {
    const key = this.ranking().key;
    return key
      ? this.players
          .captains()
          .flatMap(p => {
            const m = seasonMetadata(p, key);
            const r = m
              ? captainRecord(m, systemOfSeason(this.chosen(), key))
              : null;
            return r && r.games > 0
              ? [
                  {
                    id: p.id,
                    name: p.displayName,
                    rec: `${r.w}–${r.d}–${r.l}`,
                    rate: r.rate,
                  },
                ]
              : [];
          })
          .sort((a, b) => b.rate - a.rate)
          .slice(0, 3)
      : [];
  });

  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season of the ranking: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.ranking().key ?? ''),
  );

  // ---- DUMMY data (see flags)
  protected readonly hot = [
    {
      k: 'Streak',
      who: 'Otter',
      what: 'has 5 games without a loss',
      when: 'this week',
      top: true,
    },
    {
      k: 'Record',
      who: 'Falcon',
      what: 'scored a hat-trick in game 46',
      when: '14 November 2026',
      top: true,
    },
    {
      k: 'Rise',
      who: 'Lynx',
      what: 'went up 3 places in the table',
      when: '7 November 2026',
      top: false,
    },
  ];
  protected readonly focus = PLAYERS[2];
  private readonly features = inject(FeatureService);
  protected readonly layoutOn = computed(() =>
    this.features.isOn('FF_HOME_LAYOUT'),
  );
  private readonly mediaService = inject(MediaService);
  protected readonly photos = toSignal(
    toObservable(computed(() => this.features.isOn('FF_HOME_PHOTOS'))).pipe(
      switchMap(on =>
        on
          ? this.mediaService
              .find({ kind: 'photo', limit: 6 })
              .pipe(catchError(() => of([])))
          : of([]),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly people = computed<MediaNames>(
    () =>
      new Map(
        this.players
          .playersEntities()
          .map(p => [p.id, { label: p.displayName, link: ['/players', p.id] }]),
      ),
  );
  protected readonly comments = COMMENTS;
  protected readonly vote = VOTES[0];
  protected readonly tiles = [
    ['Rules', '/rules', 'The codex of the league'],
    ['How points work', '/scoring', 'Two rating systems'],
    ['Seasons', '/seasons', 'Awards and hall of fame'],
    ['Captains', '/captains', 'Who picks first'],
    ['Photo and video', '/media', 'The album'],
    ['History', '/history', 'Since 1980'],
  ] as const;
}
