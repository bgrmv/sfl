/**
 * The play-off of the captains tournament (GLOSSARY: «Плей-офф», S10.136, owner 2026-12-23):
 * after the regular stage the 8 best captains by win rate play quarterfinals, semifinals and the
 * final, one game each: 4 + 2 + 1 = 7 Saturdays, the end of the 52 weeks of the season.
 */

/** Captains in the play-off. */
export const PLAYOFF_SIZE = 8;

export type PlayoffRoundName = 'Quarterfinals' | 'Semifinals' | 'Final';

export interface PlayoffMatch {
  /** The higher seed. */
  a: string | null;
  b: string | null;
  seedA: number | null;
  seedB: number | null;
  /** The game that decided it: its number and the score from the side of `a`. */
  game: { number: number; scoreA: number; scoreB: number } | null;
  winner: string | null;
}

export interface PlayoffRound {
  name: PlayoffRoundName;
  matches: PlayoffMatch[];
}

export interface Playoff {
  rounds: PlayoffRound[];
  champion: string | null;
}

interface PlayedGame {
  number: number;
  first: string;
  second: string;
  scoreFirst: number;
  scoreSecond: number;
}

/** 8: 1–8, 4–5, 2–7, 3–6, so 1 and 2 meet in the final at the earliest. */
const ORDER: Record<number, [number, number][]> = {
  8: [
    [1, 8],
    [4, 5],
    [2, 7],
    [3, 6],
  ],
  4: [
    [1, 4],
    [2, 3],
  ],
  2: [[1, 2]],
};

const NAMES: Record<number, PlayoffRoundName> = {
  8: 'Quarterfinals',
  4: 'Semifinals',
  2: 'Final',
};

/**
 * The size of the bracket by the captains (S10.138): 8 and more → 8, 4–7 → 4, 3 → the final of
 * the two best; 2 play no play-off, the regular stage is their series.
 */
export function playoffSize(captains: number): number {
  if (captains >= PLAYOFF_SIZE) return 8;
  if (captains >= 4) return 4;
  return captains === 3 ? 2 : 0;
}

const empty = (): PlayoffMatch => ({
  a: null,
  b: null,
  seedA: null,
  seedB: null,
  game: null,
  winner: null,
});

/**
 * The bracket from the seeds (the standings of the regular stage, best first) and the games
 * after it, in order. A game counts when it is an undecided match of the round that goes on; a
 * draw sends the higher seed on (owner to confirm, S10.136). Other games are only statistics.
 */
export function captainsPlayoff(
  seeds: readonly string[],
  after: readonly PlayedGame[],
): Playoff {
  const size = playoffSize(seeds.length);
  if (!size) return { rounds: [], champion: null };
  const seedOf = new Map(seeds.slice(0, size).map((id, i) => [id, i + 1]));
  const rounds: PlayoffRound[] = [];
  let entrants: (string | null)[] = seeds.slice(0, size);
  const games = [...after].sort((x, y) => x.number - y.number);
  let next = 0;
  for (let n = size; n >= 2; n /= 2) {
    const pairs =
      n === size
        ? ORDER[size].map(
            ([x, y]) => [entrants[x - 1], entrants[y - 1]] as const,
          )
        : Array.from(
            { length: n / 2 },
            (_, i) => [entrants[2 * i], entrants[2 * i + 1]] as const,
          );
    const matches = pairs.map(([x, y]): PlayoffMatch => {
      if (!x || !y)
        return {
          ...empty(),
          a: x ?? null,
          b: y ?? null,
          seedA: x ? seedOf.get(x)! : null,
          seedB: y ? seedOf.get(y)! : null,
        };
      const [a, b] = seedOf.get(x)! <= seedOf.get(y)! ? [x, y] : [y, x];
      return { ...empty(), a, b, seedA: seedOf.get(a)!, seedB: seedOf.get(b)! };
    });
    // the games of this round, in order, until every match is decided
    const open = () => matches.some(m => m.a && m.b && !m.winner);
    const ready = matches.every(m => m.a && m.b);
    while (ready && open() && next < games.length) {
      const g = games[next++];
      const m = matches.find(
        x =>
          !x.winner &&
          ((x.a === g.first && x.b === g.second) ||
            (x.a === g.second && x.b === g.first)),
      );
      if (!m) continue;
      const scoreA = m.a === g.first ? g.scoreFirst : g.scoreSecond;
      const scoreB = m.a === g.first ? g.scoreSecond : g.scoreFirst;
      m.game = { number: g.number, scoreA, scoreB };
      m.winner = scoreB > scoreA ? m.b : m.a;
    }
    rounds.push({ name: NAMES[n], matches });
    entrants = matches.map(m => m.winner);
  }
  const final = rounds[rounds.length - 1].matches[0];
  return { rounds, champion: final.winner };
}

/** The round that goes on: its first match without a winner and with both captains known. */
export function currentPlayoffRound(playoff: Playoff): PlayoffRound | null {
  return (
    playoff.rounds.find(
      r => r.matches.every(m => m.a && m.b) && r.matches.some(m => !m.winner),
    ) ?? null
  );
}
