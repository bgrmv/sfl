/**
 * Reads of the player metadata for the ranking and the player page (view model only).
 * The numbers are calculated by the server (@sfl/domain); here nothing is recalculated,
 * only picked, ordered and formatted.
 */
import { byName, numberText, percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { type MetricKey } from '@shared/config/metric-catalog';
import { PLAYER_TEXTS } from '../i18n';
import {
  careerFormOf,
  getMaxRepeatedCountHelper,
  type CareerForm,
  type TournamentGame,
  publicNickname,
  sharedPlaces,
} from '@sfl/domain';
import {
  MVP_PLACES,
  type MvpPlace,
  type PlayerSeasonGamesDTO,
} from '@sfl/schemas';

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
  bySeason?: Record<string, MetadataView>;
  byCareer?: MetadataView;
  /** A period of `GET /stats/players` (S10.30). */
  byRange?: MetadataView;
  /** The same period without its last game; `null`: he had no game before it. */
  byPrevious?: MetadataView | null;
}

export interface PlayerLike {
  id: string;
  /** The names the server made for the reader (S10.95). */
  displayName: string;
  /** With the surname even when it is hidden, for the admin area; only the staff gets it. */
  wholeName?: string;
  number?: number;
  /** The photo an admin set (S15.4). */
  photo?: string;
  metadata?: unknown;
  /** Fewer than five games so far (GLOSSARY «Новичок»), said by the server (S10.46). */
  newcomer?: boolean;
  /** The person: a hidden surname or nickname goes to the staff only, with the mark (S10.168, S10.218). */
  user?:
    | {
        name?: string;
        surname?: string;
        surnameHidden?: boolean;
        /** The nickname of the person (S10.155). */
        nickname?: string;
        nicknameHidden?: boolean;
        avatar?: string;
        /** The first letters of the name and the surname (S13.10). */
        initials?: string;
        /** The states of the account (S8.32). */
        deceased?: boolean;
        archived?: boolean;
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
  /** The nickname under the name; empty when he has none or is shown by it (S10.95). */
  nickname: string;
  /** The person has died: the ribbon (S8.32). */
  deceased: boolean;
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
  /** The picture of the person; `null`: initials. */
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
  return careerFormOf(m, system === 'Ancient' ? 'ancient' : 'positional');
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

/** Wins in a row that still go on. */
export function winRun(outcomes: readonly string[]): number {
  const other = [...outcomes].reverse().findIndex(o => o !== 'W');
  return other === -1 ? outcomes.length : other;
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

/** Without a picture: the letters of the name and the surname, else of the name shown (S13.10). */
export const lettersOf = (
  p: Pick<PlayerLike, 'displayName' | 'user'>,
): string =>
  (typeof p.user === 'object' && p.user?.initials) || initials(p.displayName);

/** `+3`, `-2`, `0`: the sign is part of the text, colour is never the only carrier. */
export const signed = (n: number): string =>
  n > 0 ? `+${numberText(n)}` : numberText(n);

type WithState = { user?: PlayerLike['user'] };

/** The person has died (S8.32): the ribbon stands next to the name. */
export const isDeceased = (p: WithState): boolean =>
  typeof p.user === 'object' && !!p.user?.deceased;

/** The account is in the archive (S8.32); a guest is not told. */
export const isArchived = (p: WithState): boolean =>
  typeof p.user === 'object' && !!p.user?.archived;

/** An account can be joined to the player: not archived, not of a person who died (S8.32). */
export const canBeLinked = (p: WithState): boolean =>
  !isArchived(p) && !isDeceased(p);

/** The mark «New» (S10.46): the first five games; not for a closed account. */
export const isNew = (p: WithState & { newcomer?: boolean }): boolean =>
  !!p.newcomer && canBeLinked(p);

type Named = Pick<PlayerLike, 'user' | 'displayName' | 'wholeName'>;

const userOf = (p: Pick<PlayerLike, 'user'>) =>
  typeof p.user === 'object' ? p.user : undefined;

/**
 * The nickname for the pages of everybody: not a hidden one (S10.218), nor one that says a hidden
 * surname (the owner, 2026-12-25). The staff receives both, so the client hides it itself.
 */
export function shownNickname(p: Pick<PlayerLike, 'user'>): string {
  return publicNickname(userOf(p) ?? {});
}

/**
 * How the league calls a player where a name stands for a team, "Team Vanya" (the owner,
 * 2026-12-18 and 2026-12-22): the nickname, else "Team Ivan Petrov". In the admin: `adminCallName`.
 */
export function callName(p: Pick<PlayerLike, 'user' | 'displayName'>): string {
  return shownNickname(p) || p.displayName;
}

/** The nickname as a line under the name: not said twice when it is the name shown (S10.95). */
export function nicknameUnder(p: PlayerLike): string {
  const nickname = shownNickname(p);
  return nickname === p.displayName ? '' : nickname;
}

/** "Ivan Petrov": the name in the admin area, where a hidden surname is whole too (S10.95). */
export function adminNameOf(
  p: Pick<PlayerLike, 'displayName' | 'wholeName'>,
): string {
  return p.wholeName || p.displayName;
}

/** The nickname as the person wrote it, for the admin area only; empty when he has none. */
export function adminNickname(p: Pick<PlayerLike, 'user'>): string {
  return userOf(p)?.nickname?.trim() ?? '';
}

/** `callName` of the admin area: the nickname as it is, else the whole name. */
export function adminCallName(p: Named): string {
  return adminNickname(p) || adminNameOf(p);
}

/** `nicknameUnder` of the admin area. */
export function adminNicknameUnder(p: Named): string {
  const nickname = adminNickname(p);
  return nickname === adminNameOf(p) ? '' : nickname;
}

/** "Ivan Petrov #7"; a namesake has the number in the name already (S10.95). */
export function withNumber(p: {
  displayName: string;
  number?: number | null;
}): string {
  const number = p.number ? ` #${p.number}` : '';
  return p.displayName.endsWith(number)
    ? p.displayName
    : p.displayName + number;
}

/**
 * The three parts of `sfl-person-name` (S10.154), for the admin area only: the hint says the
 * surname. The nickname is of the person (`user.nickname`, S10.155), not of the player.
 */
export function personParts(p: Pick<PlayerLike, 'user'>): PersonParts {
  const user = userOf(p);
  return {
    name: user?.name?.trim() ?? '',
    nickname: user?.nickname?.trim() ?? '',
    surname: user?.surname?.trim() ?? '',
  };
}

/**
 * The one order of the pictures of a player (S15.4): the own photo of the person, the photo an admin
 * set; without them, the initials (S13.10).
 */
export function pictureOf(p: PlayerLike): string | null {
  const user = typeof p.user === 'object' ? p.user : undefined;
  return user?.avatar || p.photo || null;
}

/**
 * The place of every row, sorted by points before: equal points share it (GLOSSARY «Место»,
 * S10.177).
 */
export function withPlaces<T extends { pts: number }>(
  rows: readonly T[],
): (T & { rank: number })[] {
  const places = sharedPlaces(rows.map(r => r.pts));
  return rows.map((row, i) => ({ ...row, rank: places[i] }));
}

/**
 * Players who played the season, by points. Equal points share a place; among them more goals,
 * then the name go first.
 */
export function rankingRows(
  players: readonly PlayerLike[],
  season: SeasonKey,
  system: RatingSystem,
): RankingRow[] {
  const rows = players
    .flatMap(p => {
      const m = seasonMetadata(p, season);
      if (!m || m.totalGames === 0 || !hasSystem(m, system)) {
        return [];
      }
      const r = ratingOf(m, system);
      return [
        {
          id: p.id,
          name: p.displayName,
          nickname: nicknameUnder(p),
          deceased: isDeceased(p),
          ini: lettersOf(p),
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
      (a, b) => b.pts - a.pts || b.goals - a.goals || byName(a.name, b.name),
    );
  return withPlaces(rows);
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
    name: LEAGUE_TEXTS().medals[place],
    count: counts[i],
  }));
}

const perDay = (n: number, days: number) =>
  days
    ? PLAYER_TEXTS().cards.perDay(
        numberText(n / days, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
      )
    : '';

/** Cards of the player page for a season or the career. */
export function numberCards(
  m: MetadataView,
  system: RatingSystem,
  rank: number | null,
): NumberCard[] {
  const names = METRIC_TEXTS();
  const words = PLAYER_TEXTS().cards;
  const r = ratingOf(m, system);
  const o = outcomesOf(m, system);
  const card = (
    metric: MetricKey,
    value: string,
    sub = '',
    label = names[metric].name,
  ): NumberCard => ({ label, value, sub, metric });
  return [
    card(
      'games',
      String(m.totalGames),
      LEAGUE_TEXTS().record(o.won, o.draws, o.lost) +
        (o.injuries ? ` · ${words.injured(o.injuries)}` : ''),
      names.games.short,
    ),
    card(
      'goals',
      String(m.totalGoals),
      [
        perDay(m.totalGoals, m.totalGames),
        ...(m.totalFirstGoals || m.totalWinningGoals
          ? [
              words.first(m.totalFirstGoals ?? 0),
              words.winning(m.totalWinningGoals ?? 0),
            ]
          : []),
      ]
        .filter(Boolean)
        .join(' · '),
    ),
    card(
      'assists',
      String(m.totalAssists),
      perDay(m.totalAssists, m.totalGames),
      names.assists.short,
    ),
    card('ownGoals', String(m.totalGoalsByOwn)),
    card(
      'headers',
      String(m.totalGoalsByHead),
      m.totalGoals
        ? words.ofGoals(percentText(m.totalGoalsByHead / m.totalGoals))
        : '',
    ),
    ...(rank ? [card('place', `#${rank}`, words.ranking)] : []),
    card('plusMinus', signed(r.plusMinus), '', names.plusMinus.short),
    card('balance', signed(r.lastResult)),
    card(
      'mvp',
      String(m.totalMvp),
      mvpMedals(m)
        .map(x => `${x.name} ${x.count}`)
        .join(' · '),
    ),
    card(
      'winRate',
      percentText(m.totalGames ? o.won / m.totalGames : 0),
      words.streak(r.gamesMaxWinStreak ?? m.gamesMaxWinStreak),
    ),
    card('points', String(r.totalPoints), perDay(r.totalPoints, m.totalGames)),
  ];
}

export interface PointsBar {
  v: number;
  win: boolean;
  label: string;
}

type SeasonGames = PlayerSeasonGamesDTO['games'];

const systemKey = (system: RatingSystem) =>
  system === 'Positional' ? 'positional' : 'ancient';

/** Points per game of a season in the chosen system, in game order (S10.163). */
export const pointsPerGame = (
  games: SeasonGames,
  system: RatingSystem,
): PointsBar[] =>
  games.flatMap(g => {
    const own = g[systemKey(system)];
    return own
      ? [
          {
            v: own.totalPoints,
            win: own.outcome === 'W',
            label: String(g.number),
          },
        ]
      : [];
  });

/** The places in the outcomes of the system of the games he captained. */
function captainedPlaces(m: MetadataView, system: RatingSystem) {
  const outcomes = outcomesOf(m, system).outcomes;
  // In a career the positional system has outcomes of its own games only, the last ones
  const before = m.gamesIds.length - outcomes.length;
  return m.captainedGamesIds
    .map(id => m.gamesIds.indexOf(id) - before)
    .filter(i => i >= 0);
}

/** Win rate of a captain (GLOSSARY «Счёт капитана»): the outcomes of the games he captained. */
export function captainRecord(
  m: MetadataView,
  system: RatingSystem = 'Ancient',
) {
  const outcomes = outcomesOf(m, system).outcomes;
  const results = captainedPlaces(m, system).map(i => outcomes[i]);
  const w = results.filter(r => r === 'W').length;
  const d = results.filter(r => r === 'D').length;
  const l = results.filter(r => r === 'L').length;
  const games = results.length;
  return { games, w, d, l, rate: games ? Math.round((w / games) * 100) : 0 };
}

/** The form and the best win streak of a captain: only the games he captained (S10.165). */
export function captainForm(m: MetadataView, system: RatingSystem, n = 5) {
  const outcomes = outcomesOf(m, system).outcomes;
  const places = captainedPlaces(m, system);
  const last = places.slice(-n);
  const injured =
    system === 'Positional' ? (ratingOf(m, system).gamesInjured ?? []) : [];
  return {
    form: last.map(i => outcomes[i]).join(''),
    formInjured: last.flatMap((p, i) => (injured.includes(p) ? [i] : [])),
    streak: getMaxRepeatedCountHelper(
      places.map(i => (outcomes[i] === 'W' ? 1 : 0)),
      1,
    ),
  };
}

/** The games a captain led, by the side of the draft, and the goal difference of his team. */
export function captainSides(games: readonly TournamentGame[], id: string) {
  const first = games.filter(g => g.first === id);
  const second = games.filter(g => g.second === id);
  const diff = (list: readonly TournamentGame[]) =>
    list.reduce((a, g) => a + g.scoreFirst - g.scoreSecond, 0);
  return {
    first: first.length,
    second: second.length,
    plusMinus: diff(first) - diff(second),
  };
}

/**
 * The games, goals and players of a season. A game is counted once, however many played it
 * (S10.165); an own goal is a goal of the game too, as in its score.
 */
export function seasonTotals(
  players: readonly PlayerLike[],
  season: SeasonKey,
) {
  const played = players.flatMap(p => {
    const m = seasonMetadata(p, season);
    return m?.totalGames ? [m] : [];
  });
  return {
    games: new Set(played.flatMap(m => m.gamesIds ?? [])).size,
    goals: played.reduce(
      (a, m) => a + (m.totalGoals ?? 0) + (m.totalGoalsByOwn ?? 0),
      0,
    ),
    players: played.length,
  };
}

export interface SaturdayCell {
  n: number;
  state: 'played' | 'missed' | 'future';
  points: number | null;
  win: boolean;
}

/** One cell per Saturday of the season (board Player, "Saturdays of the season"). */
export function seasonSaturdays(
  games: SeasonGames,
  system: RatingSystem,
  totalWeeks: number,
  lastPlayed: number,
): SaturdayCell[] {
  const byNumber = new Map(games.map(g => [g.number, g]));
  return Array.from({ length: totalWeeks }, (_, i) => {
    const n = i + 1;
    const g = byNumber.get(n);
    if (g) {
      const own = g[systemKey(system)] ?? g.ancient;
      return {
        n,
        state: 'played' as const,
        points: own.totalPoints,
        win: own.outcome === 'W',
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
