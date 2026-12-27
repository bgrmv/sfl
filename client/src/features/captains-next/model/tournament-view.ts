import {
  captainsRoundRobin,
  captainsTournament,
  playoffSize,
  roundRobinCell,
  suggestCaptainPairs,
  tournamentGames,
  tournamentSetup,
  type PlayoffMatch,
  type PlayoffRoundName,
} from '@sfl/domain';
import type { TournamentEntrants } from '@sfl/schemas';
import { isDeceased, pairReason } from '@entities/player';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { CAPTAINS_NEXT_TEXTS } from '../i18n';

type GameLike = Parameters<typeof tournamentGames>[0][number];

export interface TournamentInput {
  /** The games of the season, any status: only the published ones count. */
  games: readonly GameLike[];
  /** Captains of the last six months: in the pool of the season that goes on. */
  recentCaptains: Iterable<string>;
  players: readonly { id: string; displayName: string; user?: unknown }[];
  /** The season goes on: the pool takes the recent captains, the next pairs are suggested. */
  current: boolean;
  /** The calendar of the organizer by ids, from the server; none: the suggestions alone. */
  calendar?: TournamentEntrants['calendar'];
  /** Names of the calendar that match no player; the server tells them to the staff only. */
  unknown?: readonly string[];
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

/** A round of the play-off in the language of the page; `@sfl/domain` gives its key. */
export const roundName = (round: PlayoffRoundName): string =>
  CAPTAINS_NEXT_TEXTS().rounds[round];

/** What the tournament of the season counts; the calendar only of the season that goes on. */
export function setupOf({
  games,
  recentCaptains,
  current,
  calendar: planned = [],
  unknown = [],
  entrants = [],
}: TournamentInput) {
  return {
    ...tournamentSetup({
      games: tournamentGames(games),
      entrants,
      recentCaptains: current ? recentCaptains : [],
      calendar: current ? planned : [],
    }),
    unknown: current ? unknown : [],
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
  const shown = new Map(players.map(p => [p.id, p.displayName]));
  const gone = new Set(
    players.filter(p => isDeceased(p as never)).map(p => p.id),
  );
  const t = CAPTAINS_NEXT_TEXTS();
  const name = (id: string) => shown.get(id) ?? LEAGUE_TEXTS().unknown;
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
          label: t.same,
          tone: 'self',
          edge: 0,
        };
      const m = roundRobinCell(table, a, b)!;
      if (!m.games)
        return {
          text: '·',
          sub: '',
          label: t.notMet(name(a), name(b)),
          tone: 'none',
          edge: 0,
        };
      return {
        text: `${m.aWins}–${m.draws}–${m.bWins}`,
        sub: LEAGUE_TEXTS().games(m.games),
        edge: Math.max(0, (m.aWins - m.bWins) / m.games),
        label: t.against(name(a), name(b), m.aWins, m.draws, m.bWins),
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
    /** `null`: nobody has won this place yet */
    id,
    name: id ? name(id) : null,
    seed,
    won: Boolean(id) && m.winner === id,
  });
  const bracket = state.playoff.rounds.map(r => ({
    name: roundName(r.name),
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
    championId: state.champion,
    /** Entrants of the season: 0 when nobody is marked and every captain counts. */
    entrants: entrants.length,
    /** Captains in the play-off: 8, 4, a final of 2, or 0 when two captains play a series. */
    playoffSize: playoffSize(entrants.length || pool.length),
    pairs,
    /** Names of the calendar that match no player: the calendar skips their games. */
    unknown,
  };
}
