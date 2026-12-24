/**
 * Reads of the player metadata for the ranking and the player page (view model only).
 * The numbers are calculated by the server (@sfl/domain); here nothing is recalculated,
 * only picked, ordered and formatted.
 */
import { type MetricKey } from '@shared/config/metric-catalog';
import { captainsMeetings as meetingsOf, type CareerForm } from '@sfl/domain';
import { MVP_MEDAL_NAMES, MVP_PLACES, type MvpPlace } from '@sfl/schemas';

export interface RatingView {
  plusMinus: number;
  lastResult: number;
  totalPoints: number;
  /** The outcomes of the system (S10.116); absent in records stored before. */
  totalWonGames?: number;
  totalDraws?: number;
  totalLostGames?: number;
  totalInjuries?: number;
  /** W, D, L, I (injured), ? (unknown), one per game of `gamesIds`. */
  gamesOutcomes?: string[];
  /** The places in `gamesOutcomes` of the games of an injury (positional only). */
  gamesInjured?: number[];
  gamesMaxWinStreak?: number;
}

export interface MetadataView {
  totalGames: number;
  totalWonGames: number;
  totalDraws: number;
  totalLostGames: number;
  totalGoals: number;
  totalGoalsByFoot: number;
  totalGoalsByHead: number;
  totalGoalsByPenalty: number;
  totalGoalsByOwn: number;
  totalAssists: number;
  totalMvp: number;
  /** The medals of MVP from the season S26/27 (S10.101); absent in records stored before. */
  totalMvpGold?: number;
  totalMvpSilver?: number;
  totalMvpBronze?: number;
  /** First and winning goals by the order of the goals (S10.97); absent in records stored before. */
  totalFirstGoals?: number;
  totalWinningGoals?: number;
  totalPlayedAsCaptain: number;
  totalPlayedAsFirstDraft: number;
  totalPlayedAsSecondDraft: number;
  gamesIds: string[];
  gamesResults: (1 | 0 | -1)[];
  gamesMaxWinStreak: number;
  captainedGamesIds: string[];
  ancientRatingSystem: RatingView;
  /** Only with games of the positional system, from S26/27 (S10.133). */
  positionalRatingSystem?: RatingView;
}

export interface PlayerMetadataView {
  byGame?: Record<string, { totalPoints?: number; hasWon?: boolean }>;
  bySeason?: Record<string, MetadataView>;
  byCareer?: MetadataView;
  /** A period of `GET /stats/players` (S10.30). */
  byRange?: MetadataView;
  /** The same period without its last game; `null`: he had no game before it. */
  byPrevious?: MetadataView | null;
}

export interface PlayerLike {
  id: string;
  nickname: string;
  number?: number;
  /** The photo an admin set (S15.4). */
  photo?: string;
  metadata?: unknown;
  /** The person: a guest gets the name, the staff the surname too (S8.10). */
  user?:
    | {
        name?: string;
        surname?: string;
        /** The nickname of the person (S10.155). */
        nickname?: string;
        avatar?: string;
        gravatar?: string;
      }
    | string;
  /** From `GET /stats/players`: played lately, and the role he started with most (S10.30). */
  active?: boolean;
  mainRole?: string | null;
  /** The side of that role he started on most often (`SEA`…), from the same answer. */
  mainSide?: string | null;
}

export type RatingSystem = 'Ancient' | 'Positional';
/** A season year as a string, or `all` for the career. */
export type SeasonKey = string;
export const ALL_TIME = 'all';
/** The period of `GET /stats/players`, read from `metadata.byRange`. */
export const RANGE = 'range';
/** The period without its last game, read from `metadata.byPrevious`: the trend of the place. */
export const PREVIOUS = 'previous';

/** The person behind a player, part by part (S10.154). */
export interface PersonParts {
  name: string;
  nickname: string;
  surname: string;
}

export interface RankingRow {
  id: string;
  rank: number;
  name: string;
  /** The name of the person behind the player, as the answer gives it (S10.106). */
  person: string;
  /** The name, the nickname and the surname of the person, for `sfl-person-name` (S10.154). */
  who: PersonParts;
  ini: string;
  no: number | null;
  days: number;
  goals: number;
  /** Goals by kind: foot, head, penalty; own goals in `og`. */
  foot: number;
  head: number;
  pen: number;
  assists: number;
  og: number;
  pm: number;
  lr: number;
  mvp: number;
  pts: number;
  form: string;
  /** The places in `form` of the games of an injury. */
  formInjured: number[];
  /** Captained a game of the period (season, career or range), by the games themselves. */
  isCaptain: boolean;
  /** The picture of the person, or the Gravatar link of the email; `null`: initials. */
  avatar: string | null;
  role: string | null;
  /** The side of the role: with it, the position code of the wizard filter (`DS`). */
  side: string | null;
  active: boolean;
  /** The games, points and injuries of the period in the system: the strength (S10.152). */
  strengthForm: CareerForm;
}

export const metadataOf = (p: PlayerLike): PlayerMetadataView =>
  (p.metadata ?? {}) as PlayerMetadataView;

export function seasonMetadata(
  p: PlayerLike,
  season: SeasonKey,
): MetadataView | null {
  const m = metadataOf(p);
  if (season === RANGE) return m.byRange ?? null;
  if (season === PREVIOUS) return m.byPrevious ?? null;
  return (season === ALL_TIME ? m.byCareer : m.bySeason?.[season]) ?? null;
}

/** Led a team in a game of the season or the career (S10.135): the games decide, no flag of the card. */
export function captainedIn(
  p: PlayerLike,
  season: SeasonKey = ALL_TIME,
): boolean {
  return (seasonMetadata(p, season)?.captainedGamesIds ?? []).length > 0;
}

/** A season or career without the positional system: no numbers and no outcomes in it. */
const NO_SYSTEM: RatingView = {
  plusMinus: 0,
  lastResult: 0,
  totalPoints: 0,
  totalWonGames: 0,
  totalDraws: 0,
  totalLostGames: 0,
  totalInjuries: 0,
  gamesOutcomes: [],
  gamesMaxWinStreak: 0,
};

/** Whether the numbers have the system: the positional one only from S26/27 (S10.133). */
export const hasSystem = (m: MetadataView, system: RatingSystem): boolean =>
  system === 'Ancient' || Boolean(m.positionalRatingSystem);

export const ratingOf = (m: MetadataView, system: RatingSystem): RatingView =>
  system === 'Ancient'
    ? m.ancientRatingSystem
    : (m.positionalRatingSystem ?? NO_SYSTEM);

/**
 * What the strength of a player needs of a period in a system (GLOSSARY: Сила игрока): its
 * games, its points, its games with an injury. The positional system counts only its own
 * games, from S26/27.
 */
export function strengthFormOf(
  m: MetadataView,
  system: RatingSystem,
): CareerForm {
  const rating = ratingOf(m, system) as RatingView & {
    gamesOutcomes?: unknown[];
    gamesInjured?: unknown[];
  };
  if (!rating) return { games: 0, points: 0, injured: 0 };
  return {
    games: Array.isArray(rating.gamesOutcomes)
      ? rating.gamesOutcomes.length
      : system === 'Ancient'
        ? (m.totalGames ?? 0)
        : 0,
    points: rating.totalPoints ?? 0,
    injured: rating.gamesInjured?.length ?? 0,
  };
}

const LETTER = { 1: 'W', 0: 'D', '-1': 'L' } as const;

/** Last `n` results as letters, the newest on the right. */
export const formLetters = (results: readonly number[], n = 5): string =>
  results
    .slice(-n)
    .map(r => LETTER[String(r) as keyof typeof LETTER] ?? 'D')
    .join('');

/**
 * The outcomes of a season in a system (GLOSSARY «Исход», «Исходы сезона», S10.116): W, D, L
 * and I (injured, no half finished). A record stored before has them only for both systems
 * together, from the results of the games.
 */
export function outcomesOf(m: MetadataView, system: RatingSystem) {
  const r = ratingOf(m, system);
  if (r.gamesOutcomes) {
    return {
      won: r.totalWonGames ?? 0,
      draws: r.totalDraws ?? 0,
      lost: r.totalLostGames ?? 0,
      injuries: r.totalInjuries ?? 0,
      outcomes: r.gamesOutcomes,
    };
  }
  return {
    won: m.totalWonGames,
    draws: m.totalDraws,
    lost: m.totalLostGames,
    injuries: 0,
    outcomes: m.gamesResults.map(
      x => LETTER[String(x) as keyof typeof LETTER] ?? 'D',
    ),
  };
}

/** The form (GLOSSARY «Форма»): the outcomes of the last `n` games, the newest on the right. */
export const formOf = (m: MetadataView, system: RatingSystem, n = 5): string =>
  outcomesOf(m, system).outcomes.slice(-n).join('');

/** The places in the form of the games he was injured in (positional only, owner 2026-12-22). */
export function formInjuredOf(
  m: MetadataView,
  system: RatingSystem,
  n = 5,
): number[] {
  if (system !== 'Positional') return [];
  const r = ratingOf(m, system);
  const start = Math.max(0, (r.gamesOutcomes?.length ?? 0) - n);
  return (r.gamesInjured ?? []).filter(i => i >= start).map(i => i - start);
}

export const initials = (name: string): string =>
  name
    .replace(/[^\p{L}\p{N}]/gu, '')
    .slice(0, 2)
    .toUpperCase() || '?';

/** `+3`, `-2`, `0`: the sign is part of the text, colour is never the only carrier. */
export const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** `Ivan Petrov`, `Ivan` or empty: what the answer of the server gives (S8.10). */
export function personOf(p: PlayerLike): string {
  const user = typeof p.user === 'object' ? p.user : undefined;
  return [user?.name, user?.surname]
    .map(x => x?.trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * The three parts of `sfl-person-name` (S10.154): trimmed, an absent part is empty. The
 * nickname is of the person (`user.nickname`, S10.155), not of the player.
 */
export function personParts(p: PlayerLike): PersonParts {
  const user = typeof p.user === 'object' ? p.user : undefined;
  return {
    name: user?.name?.trim() ?? '',
    nickname: user?.nickname?.trim() ?? '',
    surname: user?.surname?.trim() ?? '',
  };
}

/**
 * The one order of the pictures of a player (S15.4): the own photo of the person, the photo an admin
 * set, the Gravatar of the email (S10.30); without any of them, the initials.
 */
export function pictureOf(p: PlayerLike): string | null {
  const user = typeof p.user === 'object' ? p.user : undefined;
  return user?.avatar || p.photo || user?.gravatar || null;
}

/** Players who played the season, by points; a tie goes to more goals, then to the name. */
export function rankingRows(
  players: readonly PlayerLike[],
  season: SeasonKey,
  system: RatingSystem,
): RankingRow[] {
  return players
    .flatMap(p => {
      const m = seasonMetadata(p, season);
      if (!m || m.totalGames === 0 || !hasSystem(m, system)) {
        return [];
      }
      const r = ratingOf(m, system);
      return [
        {
          id: p.id,
          name: p.nickname,
          person: personOf(p),
          who: personParts(p),
          ini: initials(p.nickname),
          no: p.number ?? null,
          days: m.totalGames,
          goals: m.totalGoals,
          foot: m.totalGoalsByFoot,
          head: m.totalGoalsByHead,
          pen: m.totalGoalsByPenalty,
          assists: m.totalAssists,
          og: m.totalGoalsByOwn,
          pm: r.plusMinus,
          lr: r.lastResult,
          mvp: m.totalMvp,
          pts: r.totalPoints,
          form: formOf(m, system),
          formInjured: formInjuredOf(m, system),
          // A captain of a game of the period; the flag of the card is set by hand and goes away
          isCaptain: (m.captainedGamesIds ?? []).length > 0,
          avatar: pictureOf(p),
          role: p.mainRole ?? null,
          side: p.mainSide ?? null,
          active: Boolean(p.active),
          strengthForm: strengthFormOf(m, system),
        },
      ];
    })
    .sort(
      (a, b) =>
        b.pts - a.pts || b.goals - a.goals || a.name.localeCompare(b.name),
    )
    .map((row, i) => ({ ...row, rank: i + 1 }));
}

/** Seasons in which the player has statistics, newest first. */
export const playedSeasons = (p: PlayerLike): string[] =>
  Object.keys(metadataOf(p).bySeason ?? {})
    .filter(s => (metadataOf(p).bySeason?.[s]?.totalGames ?? 0) > 0)
    .sort((a, b) => Number(b) - Number(a));

/** Every season that any player has, newest first. */
export const allSeasons = (players: readonly PlayerLike[]): string[] =>
  [...new Set(players.flatMap(playedSeasons))].sort(
    (a, b) => Number(b) - Number(a),
  );

export interface NumberCard {
  label: string;
  value: string;
  sub: string;
  /** The entry of the catalog the hint of the card explains (S10.109). */
  metric: MetricKey;
}

export interface MvpMedalCount {
  place: MvpPlace;
  name: string;
  count: number;
}

/**
 * The medals of MVP of a footballer in a season or the career (S10.101): gold, silver and
 * bronze in order; empty when he has none (every season before S26/27).
 */
export function mvpMedals(m: MetadataView): MvpMedalCount[] {
  const counts = [
    m.totalMvpGold ?? 0,
    m.totalMvpSilver ?? 0,
    m.totalMvpBronze ?? 0,
  ];
  if (!counts.some(Boolean)) return [];
  return MVP_PLACES.map((place, i) => ({
    place,
    name: MVP_MEDAL_NAMES[place],
    count: counts[i],
  }));
}

const perDay = (n: number, days: number) =>
  days ? `${(n / days).toFixed(1)} per day` : '';

/** Cards of the player page for a season or the career. */
export function numberCards(
  m: MetadataView,
  system: RatingSystem,
  rank: number | null,
): NumberCard[] {
  const r = ratingOf(m, system);
  const o = outcomesOf(m, system);
  const rate = m.totalGames ? Math.round((o.won / m.totalGames) * 100) : 0;
  return [
    {
      label: 'Days',
      value: String(m.totalGames),
      sub:
        `${o.won} W · ${o.draws} D · ${o.lost} L` +
        (o.injuries ? ` · ${o.injuries} injured` : ''),
      metric: 'games',
    },
    {
      label: 'Goals',
      value: String(m.totalGoals),
      sub: [
        perDay(m.totalGoals, m.totalGames),
        ...(m.totalFirstGoals || m.totalWinningGoals
          ? [
              `first ${m.totalFirstGoals ?? 0}`,
              `winning ${m.totalWinningGoals ?? 0}`,
            ]
          : []),
      ]
        .filter(Boolean)
        .join(' · '),
      metric: 'goals',
    },
    {
      label: 'Assists',
      value: String(m.totalAssists),
      sub: perDay(m.totalAssists, m.totalGames),
      metric: 'assists',
    },
    {
      label: 'Own goals',
      value: String(m.totalGoalsByOwn),
      sub: '',
      metric: 'ownGoals',
    },
    {
      label: 'Headers',
      value: String(m.totalGoalsByHead),
      sub: m.totalGoals
        ? `${Math.round((m.totalGoalsByHead / m.totalGoals) * 100)}% of goals`
        : '',
      metric: 'headers',
    },
    ...(rank
      ? [
          <NumberCard>{
            label: 'Place',
            value: `#${rank}`,
            sub: 'in the ranking',
            metric: 'place',
          },
        ]
      : []),
    {
      label: '+/−',
      value: signed(r.plusMinus),
      sub: '',
      metric: 'plusMinus',
    },
    {
      label: 'Balance',
      value: signed(r.lastResult),
      sub: '',
      metric: 'balance',
    },
    {
      label: 'MVP',
      value: String(m.totalMvp),
      sub: mvpMedals(m)
        .map(x => `${x.name} ${x.count}`)
        .join(' · '),
      metric: 'mvp',
    },
    {
      label: 'Win rate',
      value: `${rate}%`,
      sub: `best streak ${r.gamesMaxWinStreak ?? m.gamesMaxWinStreak}`,
      metric: 'winRate',
    },
    {
      label: 'Points',
      value: String(r.totalPoints),
      sub: perDay(r.totalPoints, m.totalGames),
      metric: 'points',
    },
  ];
}

export interface PointsBar {
  v: number;
  win: boolean;
  label: string;
}

/** Points per game of a season from `byGame` (keys `season:number`), in game order. */
export function pointsPerGame(p: PlayerLike, season: string): PointsBar[] {
  return Object.entries(metadataOf(p).byGame ?? {})
    .flatMap(([key, g]) => {
      const [s, n] = key.split(':');
      return s === season ? [{ n: Number(n), g }] : [];
    })
    .sort((a, b) => a.n - b.n)
    .map(({ n, g }) => ({
      v: Math.max(0, g.totalPoints ?? 0),
      win: Boolean(g.hasWon),
      label: String(n),
    }));
}

/** Win rate of a captain (GLOSSARY «Счёт капитана»): the outcomes of the games he captained. */
export function captainRecord(
  m: MetadataView,
  system: RatingSystem = 'Ancient',
) {
  const outcomes = outcomesOf(m, system).outcomes;
  const results = m.captainedGamesIds
    .map(id => m.gamesIds.indexOf(id))
    .filter(i => i >= 0)
    .map(i => outcomes[i]);
  const w = results.filter(r => r === 'W').length;
  const d = results.filter(r => r === 'D').length;
  const l = results.filter(r => r === 'L').length;
  const games = results.length;
  return { games, w, d, l, rate: games ? Math.round((w / games) * 100) : 0 };
}

/** Meetings of two captains in their period (`@sfl/domain`), by the outcomes of the system. */
export const captainsMeetings = (
  a: MetadataView,
  b: MetadataView,
  system: RatingSystem = 'Ancient',
) => meetingsOf({ ...a, outcomes: outcomesOf(a, system).outcomes }, b);

const gamesOfSeason = (p: PlayerLike, season: string) =>
  Object.entries(metadataOf(p).byGame ?? {}).flatMap(([key, g]) => {
    const [s, n] = key.split(':');
    return s === season ? [{ n: Number(n), g }] : [];
  });

/** The highest game number anybody played in the season: Saturdays after it are still ahead. */
export const lastPlayedGame = (
  players: readonly PlayerLike[],
  season: string,
): number =>
  Math.max(0, ...players.flatMap(p => gamesOfSeason(p, season).map(x => x.n)));

export interface SaturdayCell {
  n: number;
  state: 'played' | 'missed' | 'future';
  points: number | null;
  win: boolean;
}

/** One cell per Saturday of the season (board Player, "Saturdays of the season"). */
export function seasonSaturdays(
  p: PlayerLike,
  season: string,
  totalWeeks: number,
  lastPlayed: number,
): SaturdayCell[] {
  const byNumber = new Map(gamesOfSeason(p, season).map(x => [x.n, x.g]));
  return Array.from({ length: totalWeeks }, (_, i) => {
    const n = i + 1;
    const g = byNumber.get(n);
    if (g) {
      return {
        n,
        state: 'played' as const,
        points: g.totalPoints ?? 0,
        win: Boolean(g.hasWon),
      };
    }
    return {
      n,
      state: n <= lastPlayed ? ('missed' as const) : ('future' as const),
      points: null,
      win: false,
    };
  });
}
