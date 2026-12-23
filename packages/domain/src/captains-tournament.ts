/**
 * The captains tournament (GLOSSARY: «Турнир капитанов», «Регулярный этап», «Плей-офф»; S10.136).
 *
 * The games are the source of the results: who led the two teams and the score. The pool comes
 * in (captains of the season and recent captains, S10.135); the calendar of the organizer, when
 * there is one, gives the order of the pairs (`captains-calendar.ts`). The regular stage is the
 * first N games of the season, then the 8 best by win rate play the play-off.
 */
import {
  calendarQueue,
  fewestRepeats,
  type CalendarEntry,
} from './captains-calendar.js';
import {
  captainsPlayoff,
  currentPlayoffRound,
  type Playoff,
} from './captains-playoff.js';

/** The regular stage: the first games of the season (owner 2026-12-23). */
export const REGULAR_STAGE_GAMES = 45;
/** Captains in one round robin of a season: C(10, 2) = 45 = 52 − 7 games of the play-off (S10.138). */
export const TOURNAMENT_MAX_CAPTAINS = 10;
/** Fewer games than this put a captain after the rest (S10.31). */
export const MIN_CAPTAIN_GAMES = 5;
/** Pairs suggested for a Saturday. */
export const SUGGESTED_PAIRS = 5;

/** A played game of the season as the tournament sees it. */
export interface TournamentGame {
  number: number;
  /** The captain of the first draft. */
  first: string;
  second: string;
  scoreFirst: number;
  scoreSecond: number;
}

export interface TournamentOptions {
  /** N, the games of the regular stage. */
  regularGames?: number;
}

/** A published game with both captains in its metadata; the rest is not a tournament game. */
export function tournamentGames(
  games: readonly {
    status: string;
    number: number;
    metadata?: {
      captainFirstDraft?: string | null;
      captainSecondDraft?: string | null;
      scoreFirstDraft?: number | null;
      scoreSecondDraft?: number | null;
    } | null;
  }[],
): TournamentGame[] {
  return games
    .flatMap(g => {
      const m = g.metadata;
      if (g.status !== 'published' || !m) return [];
      const first = m.captainFirstDraft;
      const second = m.captainSecondDraft;
      if (!first || !second || first === second) return [];
      return [
        {
          number: g.number,
          first,
          second,
          scoreFirst: m.scoreFirstDraft ?? 0,
          scoreSecond: m.scoreSecondDraft ?? 0,
        },
      ];
    })
    .sort((a, b) => a.number - b.number);
}

/** The pool of the tournament: captains of the season's games, then the recent ones. */
export function captainsPool(
  games: readonly TournamentGame[],
  recentCaptains: Iterable<string> = [],
): string[] {
  const pool = new Set<string>();
  for (const g of games) {
    pool.add(g.first);
    pool.add(g.second);
  }
  for (const id of recentCaptains) pool.add(id);
  return [...pool];
}

/** The result of a game for a captain of it: 1 win, 0 draw, -1 loss. */
function resultFor(g: TournamentGame, id: string): 1 | 0 | -1 {
  const mine = g.first === id ? g.scoreFirst : g.scoreSecond;
  const theirs = g.first === id ? g.scoreSecond : g.scoreFirst;
  return mine > theirs ? 1 : mine < theirs ? -1 : 0;
}

const involves = (g: TournamentGame, id: string) =>
  g.first === id || g.second === id;

const isPair = (g: TournamentGame, a: string, b: string) =>
  (g.first === a && g.second === b) || (g.first === b && g.second === a);

/** Meetings of two captains, counted from the side of `a`. */
export interface Meetings {
  games: number;
  aWins: number;
  draws: number;
  bWins: number;
}

/**
 * Meetings of two captains: the games both of them captained, counted from the side of the
 * first one. The outcomes are the first captain's own (GLOSSARY: «Исход»), so they follow the
 * scoring system of the caller; a game without an outcome is left out.
 */
export function captainsMeetings(
  a: {
    captainedGamesIds: readonly string[];
    gamesIds: readonly string[];
    outcomes: readonly string[];
  },
  b: { captainedGamesIds: readonly string[] },
): Meetings {
  const theirs = new Set(b.captainedGamesIds);
  const results = a.captainedGamesIds
    .filter(id => theirs.has(id))
    .map(id => a.outcomes[a.gamesIds.indexOf(id)])
    .filter(r => r !== undefined);
  return {
    games: results.length,
    aWins: results.filter(r => r === 'W').length,
    draws: results.filter(r => r === 'D').length,
    bWins: results.filter(r => r === 'L').length,
  };
}

/** Meetings of two captains in tournament games, by the score. */
export function pairMeetings(
  games: readonly TournamentGame[],
  a: string,
  b: string,
): Meetings {
  const met = games.filter(g => isPair(g, a, b));
  const results = met.map(g => resultFor(g, a));
  return {
    games: met.length,
    aWins: results.filter(r => r === 1).length,
    draws: results.filter(r => r === 0).length,
    bWins: results.filter(r => r === -1).length,
  };
}

/** The games of the regular stage: the first N of the season, in order. */
export function regularStage(
  games: readonly TournamentGame[],
  regularGames = REGULAR_STAGE_GAMES,
): TournamentGame[] {
  return [...games].sort((x, y) => x.number - y.number).slice(0, regularGames);
}

export interface RoundRobin {
  /** The captains, in the order of the pool. */
  pool: string[];
  /** Every pair of the pool once, `a` before `b` in the pool. */
  pairs: (Meetings & { a: string; b: string })[];
  /** Pairs that met at least once in the regular stage. */
  closed: number;
  /** All the pairs of the pool. */
  total: number;
  /** Pairs that have not met yet. */
  unplayed: [string, string][];
}

/**
 * The table "everyone against everyone" of the regular stage. A captain of a game who is not
 * in the pool joins it at the end: the games are the truth.
 */
export function captainsRoundRobin(
  games: readonly TournamentGame[],
  pool: readonly string[],
  { regularGames = REGULAR_STAGE_GAMES }: TournamentOptions = {},
): RoundRobin {
  const regular = regularStage(games, regularGames);
  const all = captainsPool(regular, []);
  const ids = [...new Set([...pool, ...all])];
  const pairs: RoundRobin['pairs'] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      pairs.push({
        a: ids[i],
        b: ids[j],
        ...pairMeetings(regular, ids[i], ids[j]),
      });
    }
  }
  const unplayed = pairs
    .filter(p => p.games === 0)
    .map(p => [p.a, p.b] as [string, string]);
  return {
    pool: ids,
    pairs,
    closed: pairs.length - unplayed.length,
    total: pairs.length,
    unplayed,
  };
}

/** The record of `a` against `b` from the table, from the side of `a`. */
export function roundRobinCell(
  table: RoundRobin,
  a: string,
  b: string,
): Meetings | null {
  const p = table.pairs.find(
    x => (x.a === a && x.b === b) || (x.a === b && x.b === a),
  );
  if (!p) return null;
  return p.a === a
    ? { games: p.games, aWins: p.aWins, draws: p.draws, bWins: p.bWins }
    : { games: p.games, aWins: p.bWins, draws: p.draws, bWins: p.aWins };
}

export interface CaptainStanding {
  id: string;
  games: number;
  w: number;
  d: number;
  l: number;
  /** Win rate, whole percent. */
  rate: number;
  /** Fewer than 5 games: after the rest. */
  few: boolean;
}

/** The captains by win rate in the given games; fewer than 5 games go after the rest. */
export function captainStandings(
  games: readonly TournamentGame[],
  pool: readonly string[] = [],
): CaptainStanding[] {
  const ids = [...new Set([...pool, ...captainsPool(games, [])])];
  return ids
    .map(id => {
      const results = games
        .filter(g => involves(g, id))
        .map(g => resultFor(g, id));
      const w = results.filter(r => r === 1).length;
      const d = results.filter(r => r === 0).length;
      const l = results.filter(r => r === -1).length;
      const n = results.length;
      return {
        id,
        games: n,
        w,
        d,
        l,
        rate: n ? Math.round((w / n) * 100) : 0,
        few: n < MIN_CAPTAIN_GAMES,
        exact: n ? w / n : 0,
      };
    })
    .sort(
      (x, y) =>
        Number(x.few) - Number(y.few) ||
        y.exact - x.exact ||
        y.games - x.games ||
        y.w - x.w,
    )
    .map(({ exact: _exact, ...s }) => s);
}

/**
 * N(k), the games of the regular stage for k entrants (S10.138): the most up to 45 with the same
 * number of games for everybody, that is 2N divisible by k.
 */
export function regularStageGames(
  captains: number,
  limit = REGULAR_STAGE_GAMES,
): number {
  if (captains < 2) return 0;
  for (let n = limit; n > 0; n--) if ((2 * n) % captains === 0) return n;
  return 0;
}

/**
 * What the tournament of a season counts (S10.138): with entrants, only the games of two of
 * them, the entrants as the pool and N by their number; without, the season as it is.
 */
export function tournamentInput(
  games: readonly TournamentGame[],
  entrants: readonly string[],
): { games: TournamentGame[]; pool: string[]; regularGames: number } {
  if (!entrants.length)
    return { games: [...games], pool: [], regularGames: REGULAR_STAGE_GAMES };
  const set = new Set(entrants);
  return {
    games: games.filter(g => set.has(g.first) && set.has(g.second)),
    pool: [...entrants],
    regularGames: regularStageGames(entrants.length),
  };
}

export interface TournamentSetup {
  games: TournamentGame[];
  /** The captains in the order they are expected: the calendar first. */
  pool: string[];
  regularGames: number;
  /** The calendar of the entrants: the games of two entrants. */
  calendar: CalendarEntry[];
}

/**
 * The tournament the page Captains and the wizard show (S10.138): with entrants, their games,
 * their pool in the order of the calendar and N(k); without, the season and the recent captains.
 */
export function tournamentSetup({
  games,
  entrants = [],
  recentCaptains = [],
  calendar = [],
}: {
  games: readonly TournamentGame[];
  entrants?: readonly string[];
  recentCaptains?: Iterable<string>;
  calendar?: readonly CalendarEntry[];
}): TournamentSetup {
  if (!entrants.length)
    return {
      games: [...games],
      pool: orderedPool(games, recentCaptains, calendar),
      regularGames: REGULAR_STAGE_GAMES,
      calendar: [...calendar],
    };
  const input = tournamentInput(games, entrants);
  const set = new Set(entrants);
  const own = calendar.filter(c => set.has(c.first) && set.has(c.second));
  return {
    games: input.games,
    pool: orderedPool(input.games, entrants, own, input.regularGames),
    regularGames: input.regularGames,
    calendar: own,
  };
}

export type JoinRefusal = 'full' | 'late';

/**
 * Whether a captain may join the tournament (S10.138): at most 10 entrants, and after the start
 * only while the pairs not played yet fit the games left of the regular stage of the new N.
 */
export function canJoinTournament(
  games: readonly TournamentGame[],
  entrants: readonly string[],
  newcomer: string,
): { ok: true } | { ok: false; reason: JoinRefusal } {
  if (entrants.includes(newcomer)) return { ok: true };
  const all = [...entrants, newcomer];
  if (all.length > TOURNAMENT_MAX_CAPTAINS) return { ok: false, reason: 'full' };
  const input = tournamentInput(games, all);
  const regular = regularStage(input.games, input.regularGames);
  const met = new Set(regular.map(g => [g.first, g.second].sort().join('|')));
  const pairsLeft = (all.length * (all.length - 1)) / 2 - met.size;
  const gamesLeft = input.regularGames - regular.length;
  return pairsLeft <= gamesLeft ? { ok: true } : { ok: false, reason: 'late' };
}

export interface TournamentState {
  stage: 'regular' | 'playoff' | 'done';
  /** The champion: the winner of the final, or of the series of two captains (S10.138). */
  champion: string | null;
  /** Games of the regular stage played, of N. */
  regularPlayed: number;
  regularGames: number;
  standings: CaptainStanding[];
  /**
   * The bracket of the play-off: from the standings of the regular stage once it is over; while
   * it goes on, the bracket "if the regular stage ended today", without games.
   */
  playoff: Playoff;
}

/** Where the tournament is: the regular stage, the play-off (8 → 1/4 → 1/2 → final) or done. */
export function captainsTournament(
  games: readonly TournamentGame[],
  pool: readonly string[],
  { regularGames = REGULAR_STAGE_GAMES }: TournamentOptions = {},
): TournamentState {
  const sorted = [...games].sort((x, y) => x.number - y.number);
  const regular = sorted.slice(0, regularGames);
  const standings = captainStandings(regular, pool);
  const seeds = standings.filter(s => s.games > 0).map(s => s.id);
  const over = regular.length >= regularGames;
  const playoff = captainsPlayoff(
    seeds,
    over ? sorted.slice(regularGames) : [],
  );
  // two captains play no play-off: the regular stage is their series
  const champion = playoff.rounds.length
    ? playoff.champion
    : over && seeds.length === 2
      ? seeds[0]
      : null;
  return {
    stage: champion
      ? 'done'
      : over && playoff.rounds.length
        ? 'playoff'
        : 'regular',
    champion,
    regularPlayed: regular.length,
    regularGames,
    standings,
    playoff,
  };
}

export interface PairSuggestion {
  /** The captain of the first draft. */
  first: string;
  second: string;
  /** Meetings of the pair in the regular stage. */
  meetings: number;
  /** Games of the two together in the regular stage. */
  gamesTogether: number;
  /** The last game of the one of the two who played longer ago; null: one of them never played. */
  waitingSince: number | null;
  /** Both wanted the same draft: one of them repeats his last role. */
  rolesBroken: boolean;
  /** A match of the play-off. */
  final: boolean;
  /** The first game of the plan of the regular stage without a repeated draft. */
  planned: boolean;
  /** The number of the game in the calendar of the organizer; null: not from the calendar. */
  calendar: number | null;
}

/** Steps of the search of a plan, over all its attempts; past it the order of the suggestions decides alone. */
export const PLAN_BUDGET = 200_000;
/** Steps of one attempt: short attempts with other ties find a plan sooner than one long search. */
const ATTEMPT_STEPS = 1_000;

/**
 * A plan of the rest of the regular stage in which nobody repeats his draft (owner 2026-12-23):
 * a search in the order of the suggestions, the unplayed pairs first and everybody with his
 * share of the games. Who did not come is left out of the first game only. The first attempt
 * keeps the order, the next ones break its ties at random; null when no plan was found within
 * the budget.
 */
export function planRegularStage(
  games: readonly TournamentGame[],
  pool: readonly string[],
  absent: Iterable<string> = [],
  {
    regularGames = REGULAR_STAGE_GAMES,
    budget = PLAN_BUDGET,
  }: TournamentOptions & { budget?: number } = {},
): [string, string][] | null {
  const regular = regularStage(games, regularGames);
  const rest = regularGames - regular.length;
  if (rest <= 0) return [];
  const ids = [...new Set([...pool, ...captainsPool(regular, [])])];
  const k = ids.length;
  if (k < 2) return null;
  const index = new Map(ids.map((id, i) => [id, i]));
  const away = new Set([...absent].map(id => index.get(id)));
  const met = new Int32Array(k * k);
  const count = new Int32Array(k);
  const firsts = new Int32Array(k);
  /** 0: never played, 1: first draft last time, 2: second. */
  const role = new Int8Array(k);
  const last = new Float64Array(k).fill(-Infinity);
  for (const g of regular) {
    const f = index.get(g.first)!;
    const s = index.get(g.second)!;
    met[f * k + s]++;
    met[s * k + f]++;
    count[f]++;
    count[s]++;
    firsts[f]++;
    role[f] = 1;
    role[s] = 2;
    last[f] = last[s] = g.number;
  }
  const cap = Math.max(Math.ceil((2 * regularGames) / k), ...count);
  const floor = Math.floor((2 * regularGames) / k);
  /**
   * Whether the games left can still be filled: everybody between his share and the cap, and
   * as many first drafts as games, since the drafts of a captain alternate from his last one.
   */
  const fillable = (left: number) => {
    let low = 0;
    let high = 0;
    let firstLow = 0;
    let firstHigh = 0;
    for (let i = 0; i < k; i++) {
      const from = Math.max(0, floor - count[i]);
      const to = cap - count[i];
      if (to < from) return false;
      low += from;
      high += to;
      // the fewest and the most first drafts in from..to games
      const firstOf = (n: number, startFirst: boolean) =>
        startFirst ? Math.ceil(n / 2) : Math.floor(n / 2);
      if (role[i] === 0) {
        firstLow += firstOf(from, false);
        firstHigh += firstOf(to, true);
      } else {
        firstLow += firstOf(from, role[i] === 2);
        firstHigh += firstOf(to, role[i] === 2);
      }
    }
    return (
      low <= 2 * left &&
      2 * left <= high &&
      firstLow <= left &&
      left <= firstHigh
    );
  };
  const plan: [number, number][] = [];
  let steps = 0;
  /** Ties of an attempt after the first are broken at random: one order can get stuck for long. */
  let random: (() => number) | null = null;
  const search = (step: number): boolean => {
    if (step === rest) return true;
    if (++steps > ATTEMPT_STEPS || !fillable(rest - step)) return false;
    let fewest = Infinity;
    const pairs: [number, number][] = [];
    for (let i = 0; i < k; i++) {
      if (count[i] >= cap || (step === 0 && away.has(i))) continue;
      for (let j = i + 1; j < k; j++) {
        if (count[j] >= cap || (step === 0 && away.has(j))) continue;
        const m = met[i * k + j];
        if (m < fewest) {
          fewest = m;
          pairs.length = 0;
        }
        if (m === fewest) pairs.push([i, j]);
      }
    }
    const ranked = pairs.map(([a, b]) => ({
      a,
      b,
      together: count[a] + count[b],
      waiting: Math.min(last[a], last[b]),
      luck: random ? random() : 0,
    }));
    ranked.sort(
      (x, y) =>
        x.together - y.together ||
        (random
          ? x.luck - y.luck
          : x.waiting === y.waiting
            ? 0
            : x.waiting - y.waiting),
    );
    for (const { a, b } of ranked) {
      const options: [number, number][] = [];
      const aFirst = role[a] !== 1 && role[b] !== 2;
      const bFirst = role[b] !== 1 && role[a] !== 2;
      if (aFirst && bFirst) {
        options.push(firsts[a] <= firsts[b] ? [a, b] : [b, a]);
        options.push(firsts[a] <= firsts[b] ? [b, a] : [a, b]);
      } else if (aFirst) options.push([a, b]);
      else if (bFirst) options.push([b, a]);
      for (const [f, s] of options) {
        const saved = [role[f], role[s], last[f], last[s]] as const;
        met[f * k + s]++;
        met[s * k + f]++;
        count[f]++;
        count[s]++;
        firsts[f]++;
        role[f] = 1;
        role[s] = 2;
        last[f] = last[s] = regular.length + step + 1;
        plan.push([f, s]);
        if (search(step + 1)) return true;
        plan.pop();
        met[f * k + s]--;
        met[s * k + f]--;
        count[f]--;
        count[s]--;
        firsts[f]--;
        [role[f], role[s], last[f], last[s]] = saved;
        if (steps > ATTEMPT_STEPS) return false;
      }
    }
    return false;
  };
  for (let attempt = 0; attempt * ATTEMPT_STEPS < budget; attempt++) {
    steps = 0;
    random = attempt === 0 ? null : seeded(attempt);
    if (search(0)) return plan.map(([f, s]) => [ids[f], ids[s]]);
  }
  return null;
}

/** A repeatable random number in [0, 1) (mulberry32): the same games give the same plan. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CaptainHistory {
  games: number;
  firsts: number;
  last: number | null;
  lastRole: 'first' | 'second' | null;
}

function histories(games: readonly TournamentGame[]) {
  const map = new Map<string, CaptainHistory>();
  const of = (id: string) => {
    let h = map.get(id);
    if (!h) {
      h = { games: 0, firsts: 0, last: null, lastRole: null };
      map.set(id, h);
    }
    return h;
  };
  for (const g of [...games].sort((x, y) => x.number - y.number)) {
    const f = of(g.first);
    f.games++;
    f.firsts++;
    f.last = g.number;
    f.lastRole = 'first';
    const s = of(g.second);
    s.games++;
    s.last = g.number;
    s.lastRole = 'second';
  }
  return (id: string) =>
    map.get(id) ?? { games: 0, firsts: 0, last: null, lastRole: null };
}

/**
 * The drafts of a pair: first goes the one who was second in his last game. When both want the
 * same draft, the one with fewer first drafts goes first and the alternation is broken.
 */
function roles(
  a: string,
  b: string,
  history: (id: string) => CaptainHistory,
): { first: string; second: string; rolesBroken: boolean } {
  const ha = history(a);
  const hb = history(b);
  const wants = (h: CaptainHistory) =>
    h.lastRole === 'second'
      ? 'first'
      : h.lastRole === 'first'
        ? 'second'
        : null;
  const wa = wants(ha);
  const wb = wants(hb);
  if (wa && wb && wa !== wb) {
    return wa === 'first'
      ? { first: a, second: b, rolesBroken: false }
      : { first: b, second: a, rolesBroken: false };
  }
  if (wa && !wb) {
    return wa === 'first'
      ? { first: a, second: b, rolesBroken: false }
      : { first: b, second: a, rolesBroken: false };
  }
  if (wb && !wa) {
    return wb === 'first'
      ? { first: b, second: a, rolesBroken: false }
      : { first: a, second: b, rolesBroken: false };
  }
  const aFirst =
    ha.firsts < hb.firsts || (ha.firsts === hb.firsts && ha.games <= hb.games);
  return aFirst
    ? { first: a, second: b, rolesBroken: wa !== null }
    : { first: b, second: a, rolesBroken: wa !== null };
}

/**
 * Up to 5 pairs for the next Saturday, without the captains who did not come.
 *
 * With a calendar (owner 2026-12-23): first the games left in it, in its order, each pair once;
 * the drafts are not the calendar's but the fewest repeated drafts over the rest of it
 * (`fewestRepeats`). Then, or without a calendar: the next game of the plan without a repeated
 * draft (`planRegularStage`, only without a calendar), then by fewer meetings of the pair
 * (unplayed first), fewer games of the two together and the longer wait. In the play-off: the
 * open matches of the round that goes on.
 */
export function suggestCaptainPairs(
  games: readonly TournamentGame[],
  pool: readonly string[],
  absent: Iterable<string> = [],
  {
    regularGames = REGULAR_STAGE_GAMES,
    limit = SUGGESTED_PAIRS,
    plan = true,
    calendar = [],
  }: TournamentOptions & {
    limit?: number;
    plan?: boolean;
    calendar?: readonly CalendarEntry[];
  } = {},
): PairSuggestion[] {
  const away = new Set(absent);
  const state = captainsTournament(games, pool, { regularGames });
  const regular = regularStage(games, regularGames);
  const stats = (
    f: string,
    s: string,
    history: (id: string) => CaptainHistory,
  ) => {
    const hf = history(f);
    const hs = history(s);
    return {
      meetings: pairMeetings(regular, f, s).games,
      gamesTogether: hf.games + hs.games,
      waitingSince:
        hf.last === null || hs.last === null
          ? null
          : Math.min(hf.last, hs.last),
    };
  };
  if (state.stage !== 'regular') {
    const round = currentPlayoffRound(state.playoff);
    if (!round) return [];
    const history = histories(games);
    return round.matches
      .filter(m => m.a && m.b && !m.winner && !away.has(m.a) && !away.has(m.b))
      .slice(0, limit)
      .map(m => ({
        ...roles(m.a!, m.b!, history),
        ...stats(m.a!, m.b!, history),
        final: true,
        planned: false,
        calendar: null,
      }));
  }
  const history = histories(regular);
  const ids = [
    ...new Set([
      ...pool,
      ...captainsPool(regular, []),
      ...calendar.flatMap(c => [c.first, c.second]),
    ]),
  ].filter(id => !away.has(id));
  const candidates: (PairSuggestion & { order: number })[] = [];
  let order = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      candidates.push({
        ...roles(a, b, history),
        ...stats(a, b, history),
        final: false,
        planned: false,
        calendar: null,
        order: order++,
      });
    }
  }
  const wait = (s: PairSuggestion) => s.waitingSince ?? -Infinity;
  const ranked = candidates.sort(
    (x, y) =>
      x.meetings - y.meetings ||
      x.gamesTogether - y.gamesTogether ||
      wait(x) - wait(y) ||
      Number(x.rolesBroken) - Number(y.rolesBroken) ||
      x.order - y.order,
  );
  const pairKey = (a: string, b: string) => [a, b].sort().join('|');
  if (calendar.length) {
    const queue = calendarQueue(regular, calendar);
    const picked: PairSuggestion[] = [];
    const taken = new Set<string>();
    for (const entry of queue) {
      if (picked.length >= limit) break;
      if (away.has(entry.first) || away.has(entry.second)) continue;
      const key = pairKey(entry.first, entry.second);
      if (taken.has(key)) continue;
      taken.add(key);
      // this game now, then the rest of the calendar in its order
      const [[f, s]] = fewestRepeats(regular, [
        entry,
        ...queue.filter(e => e !== entry),
      ]).drafts;
      picked.push({
        first: f,
        second: s,
        ...stats(f, s, history),
        rolesBroken:
          history(f).lastRole === 'first' || history(s).lastRole === 'second',
        final: false,
        planned: false,
        calendar: entry.number,
      });
    }
    const rest = ranked
      .filter(c => !taken.has(pairKey(c.first, c.second)))
      .map(({ order: _order, ...c }) => c);
    return [...picked, ...rest].slice(0, limit);
  }
  // The plan without a repeated draft goes first, with its own drafts
  const [next] =
    (plan && planRegularStage(games, pool, away, { regularGames })) || [];
  if (next) {
    const at = ranked.findIndex(
      c => pairKey(c.first, c.second) === pairKey(next[0], next[1]),
    );
    if (at >= 0) {
      const [c] = ranked.splice(at, 1);
      ranked.unshift({
        ...c,
        first: next[0],
        second: next[1],
        rolesBroken: false,
        planned: true,
      });
    }
  }
  return ranked.slice(0, limit).map(({ order: _order, ...s }) => s);
}

/**
 * The pool in the order the captains are expected (owner 2026-12-23): first by their next game in
 * what is left of the calendar, then the captains of the season's games, then the recent ones.
 */
export function orderedPool(
  games: readonly TournamentGame[],
  recentCaptains: Iterable<string> = [],
  calendar: readonly CalendarEntry[] = [],
  regularGames = REGULAR_STAGE_GAMES,
): string[] {
  const queue = calendarQueue(regularStage(games, regularGames), calendar);
  return [
    ...new Set([
      ...queue.flatMap(c => [c.first, c.second]),
      ...captainsPool(games, recentCaptains),
    ]),
  ];
}
