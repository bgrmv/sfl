import {
  captainsRoundRobin,
  captainsTournament,
  playoffSize,
  resolveCalendar,
  roundRobinCell,
  suggestCaptainPairs,
  tournamentGames,
  tournamentSetup,
  type CalendarNames,
  type PlayoffMatch,
} from '@sfl/domain';
import { isDeceased, pairReason } from '@entities/player';

type GameLike = Parameters<typeof tournamentGames>[0][number];

export interface TournamentInput {
  /** The games of the season, any status: only the published ones count. */
  games: readonly GameLike[];
  /** Captains of the last six months: in the pool of the season that goes on. */
  recentCaptains: Iterable<string>;
  players: readonly { id: string; nickname: string; user?: unknown }[];
  /** The season goes on: the pool takes the recent captains, the next pairs are suggested. */
  current: boolean;
  /** The calendar of the organizer for the season, by nicknames; none: the suggestions alone. */
  calendar?: readonly CalendarNames[];
  /** Who plays the tournament this season (S10.138); none: every captain of the season. */
  entrants?: readonly string[];
}

/** Two captains and their games of the regular stage, each pair once (S10.190). */
export interface MetPair {
  aId: string;
  bId: string;
  a: string;
  b: string;
  text: string;
  sub: string;
  tone: CellTone;
}

export type CellTone = 'self' | 'none' | 'lead' | 'trail' | 'even';

export interface MatrixCell {
  text: string;
  /** Under the record: how many games the pair played. */
  sub: string;
  /** How clear the lead of the row is, 0…1: (wins − losses) / games; 0 when it does not lead. */
  edge: number;
  /** For a screen reader: the record in words. */
  label: string;
  tone: CellTone;
}

/** What the tournament of the season counts; the calendar only of the season that goes on. */
export function setupOf({
  games,
  recentCaptains,
  players,
  current,
  calendar: names = [],
  entrants = [],
}: TournamentInput) {
  const resolved = resolveCalendar(current ? names : [], players);
  return {
    ...tournamentSetup({
      games: tournamentGames(games),
      entrants,
      recentCaptains: current ? recentCaptains : [],
      calendar: resolved.calendar,
    }),
    /** Names of the calendar that match no player: the calendar skips their games. */
    unknown: resolved.unknown,
  };
}

/**
 * The captains tournament of a season for the page Captains (S10.136): the table "everyone
 * against everyone" of the regular stage, the next pairs (the calendar first) and the play-off.
 */
export function tournamentView(input: TournamentInput) {
  const { players, current, entrants = [] } = input;
  const {
    games: played,
    pool,
    regularGames,
    calendar,
    unknown,
  } = setupOf(input);
  const state = captainsTournament(played, pool, { regularGames });
  const table = captainsRoundRobin(played, pool, { regularGames });
  const nicknames = new Map(players.map(p => [p.id, p.nickname]));
  const gone = new Set(
    players.filter(p => isDeceased(p as never)).map(p => p.id),
  );
  const name = (id: string | null) =>
    id ? (nicknames.get(id) ?? 'Unknown') : 'TBD';
  // The rows go as the standings: the leader first, who never captained last
  const order = state.standings.map(s => s.id);
  const rows = order.map(a => ({
    id: a,
    name: name(a),
    deceased: gone.has(a),
    cells: order.map((b): MatrixCell => {
      if (a === b)
        return {
          text: '—',
          sub: '',
          label: 'Same captain',
          tone: 'self',
          edge: 0,
        };
      const m = roundRobinCell(table, a, b)!;
      if (!m.games)
        return {
          text: '·',
          sub: '',
          label: `${name(a)} and ${name(b)} have not met`,
          tone: 'none',
          edge: 0,
        };
      return {
        text: `${m.aWins}–${m.draws}–${m.bWins}`,
        sub: `${m.games} ${m.games === 1 ? 'game' : 'games'}`,
        edge: Math.max(0, (m.aWins - m.bWins) / m.games),
        label: `${name(a)} against ${name(b)}: ${m.aWins} wins, ${m.draws} draws, ${m.bWins} losses`,
        tone: m.aWins > m.bWins ? 'lead' : m.aWins < m.bWins ? 'trail' : 'even',
      };
    }),
  }));
  // Each pair once: the higher in the standings first
  const met = rows.flatMap((r, i) =>
    r.cells.flatMap((c, j): MetPair[] =>
      j > i && c.tone !== 'none'
        ? [
            {
              aId: r.id,
              bId: rows[j].id,
              a: r.name,
              b: rows[j].name,
              text: c.text,
              sub: c.sub,
              tone: c.tone,
            },
          ]
        : [],
    ),
  );
  const side = (id: string | null, seed: number | null, m: PlayoffMatch) => ({
    name: name(id),
    seed,
    won: Boolean(id) && m.winner === id,
  });
  const bracket = state.playoff.rounds.map(r => ({
    name: r.name,
    matches: r.matches.map(m => ({
      a: side(m.a, m.seedA, m),
      b: side(m.b, m.seedB, m),
      score: m.game ? `${m.game.scoreA}:${m.game.scoreB}` : '',
      game: m.game?.number ?? null,
    })),
  }));
  const pairs = current
    ? suggestCaptainPairs(played, pool, [], { calendar, regularGames }).map(
        s => ({
          firstId: s.first,
          secondId: s.second,
          first: name(s.first),
          second: name(s.second),
          reason: pairReason(s),
          planned: s.planned,
          calendar: s.calendar,
          final: s.final,
        }),
      )
    : [];
  return {
    stage: state.stage,
    regularPlayed: state.regularPlayed,
    regularGames: state.regularGames,
    closed: table.closed,
    total: table.total,
    rows,
    met,
    bracket,
    champion: state.champion ? name(state.champion) : null,
    /** Entrants of the season: 0 when nobody is marked and every captain counts. */
    entrants: entrants.length,
    /** Captains in the play-off: 8, 4, a final of 2, or 0 when two captains play a series. */
    playoffSize: playoffSize(entrants.length || pool.length),
    pairs,
    /** Names of the calendar that match no player: the calendar skips their games. */
    unknown,
  };
}
