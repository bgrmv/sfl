import {
  captainForm,
  seasonMetadata,
  signed,
  type PlayerLike,
  type RankingRow,
  type RatingSystem,
} from '@entities/player';
import type { MetricKey } from '@shared/config/metric-catalog';
import { numberText, percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import type { RadarAxis } from '@shared/ui/kit';
import { seasonLabel as labelOf } from '@sfl/domain';
import { seasonLabel } from '@shared/lib/season-label';
import { COMPARE_TEXTS } from '../i18n';
import type {
  CaptainResults,
  MeetingGame,
  PlayerRecord,
  SystemComparison,
} from '@sfl/schemas';

export const MODES = ['players', 'captains'] as const;
export type CompareMode = (typeof MODES)[number];

/** A row of the table; `better`: whose number leads. */
export interface CompareRow {
  t: string;
  metric: MetricKey | null;
  fa: string;
  fb: string;
  better: 'a' | 'b' | null;
  /** The numbers behind the text; `null`: there is nothing to count. */
  a: number | null;
  b: number | null;
  /** The end of the scale of the bars; without it, the larger of the two. */
  full?: number;
  lessIsBetter: boolean;
}

/** A season in the address, as on the statistics: `2027` is `26-27`, the career is `all`. */
export const seasonParam = (key: string): string =>
  key === 'all' ? key : labelOf(Number(key)).slice(1).replace('/', '-');

/** The two of the address; who has no games in the season gives the place to the next one. */
export function pickPair<R extends { id: string }>(
  rows: readonly R[],
  wantedA: string | null,
  wantedB: string | null,
): [R | null, R | null] {
  const a =
    rows.find(r => r.id === wantedA) ??
    rows.find(r => r.id !== wantedB) ??
    null;
  const b =
    rows.find(r => r.id === wantedB && r !== a) ??
    rows.find(r => r !== a) ??
    null;
  return [a, b];
}

function row(
  t: string,
  metric: MetricKey | null,
  [a, b]: readonly [number | null, number | null],
  fmt: (n: number) => string = numberText,
  {
    lessIsBetter = false,
    full,
  }: { lessIsBetter?: boolean; full?: number } = {},
): CompareRow {
  const sign = lessIsBetter ? -1 : 1;
  const lead = a === null || b === null ? 0 : sign * (a - b);
  const text = (n: number | null) => (n === null ? '–' : fmt(n));
  return {
    t,
    metric,
    fa: text(a),
    fb: text(b),
    better: lead > 0 ? 'a' : lead < 0 ? 'b' : null,
    a,
    b,
    full,
    lessIsBetter,
  };
}

/** A bar of one side: its length in percent and whether the number is below zero. */
export interface CompareBar {
  width: number;
  below: boolean;
}

/** The two bars of a row on one scale; the length is the size of the number, without the sign. */
export function barsOf({
  a,
  b,
  full,
}: Pick<CompareRow, 'a' | 'b' | 'full'>): [CompareBar, CompareBar] {
  const size = (n: number | null) => Math.abs(n ?? 0);
  const end = full ?? Math.max(size(a), size(b));
  const bar = (n: number | null): CompareBar => ({
    width: end ? Math.round((size(n) / end) * 100) : 0,
    below: (n ?? 0) < 0,
  });
  return [bar(a), bar(b)];
}

/** The numbers of two players from the ranking of the season. */
export function playerRows(a: RankingRow, b: RankingRow): CompareRow[] {
  const both = (pick: (r: RankingRow) => number) => [pick(a), pick(b)] as const;
  const m = METRIC_TEXTS();
  return [
    row(
      m.points.short,
      'points',
      both(r => r.pts),
    ),
    row(
      m.games.short,
      'games',
      both(r => r.days),
    ),
    row(
      m.goals.short,
      'goals',
      both(r => r.goals),
    ),
    row(
      m.assists.short,
      'assists',
      both(r => r.assists),
    ),
    row(
      'MVP',
      'mvp',
      both(r => r.mvp),
    ),
    row(
      '+/−',
      'plusMinus',
      both(r => r.pm),
      signed,
    ),
    row(
      m.balance.short,
      'balance',
      both(r => r.lr),
      signed,
    ),
  ];
}

export const gamesOf = (c: CaptainResults) => c.first.games + c.second.games;
/** The share of wins; `null` without games: not the same as 0%. */
export const rate = (won: number, games: number) =>
  games ? Math.round((won / games) * 100) : null;
const percent = (n: number) => percentText(n / 100);

/** What the teams of two captains did (GLOSSARY «Счёт капитана»), `streaks` from the metadata. */
export function captainRows(
  { a, b }: Pick<SystemComparison['captains'], 'a' | 'b'>,
  streaks: readonly [number, number],
): CompareRow[] {
  const both = <T>(pick: (c: CaptainResults) => T) =>
    [pick(a), pick(b)] as const;
  const perGame = (goals: number, games: number) =>
    games ? Math.round((goals / games) * 10) / 10 : null;
  const t = COMPARE_TEXTS().rows;
  return [
    row(t.gamesAsCaptain, null, both(gamesOf)),
    row(
      t.winRate,
      'captainRecord',
      both(c => rate(c.first.won + c.second.won, gamesOf(c))),
      percent,
      { full: 100 },
    ),
    row(
      t.winRateFirst,
      'firstDraft',
      both(c => rate(c.first.won, c.first.games)),
      percent,
      { full: 100 },
    ),
    row(
      t.winRateSecond,
      'secondDraft',
      both(c => rate(c.second.won, c.second.games)),
      percent,
      { full: 100 },
    ),
    row(
      t.goalsFor,
      null,
      both(c => perGame(c.goalsFor, gamesOf(c))),
    ),
    row(
      t.goalsAgainst,
      null,
      both(c => perGame(c.goalsAgainst, gamesOf(c))),
      numberText,
      { lessIsBetter: true },
    ),
    row(
      t.goalDifference,
      null,
      both(c => c.goalsFor - c.goalsAgainst),
      signed,
    ),
    row(t.bestStreak, 'streak', streaks),
  ];
}

/** The form and the streak of a person as captain, by the ranking of the season. */
export function captainFormOf(
  players: readonly PlayerLike[],
  id: string,
  season: string,
  system: RatingSystem,
) {
  const player = players.find(p => p.id === id);
  const metadata = player && seasonMetadata(player, season);
  return metadata
    ? captainForm(metadata, system)
    : { form: '', formInjured: [], streak: 0 };
}

/** The style of play of two on one radar; empty when one of them has no numbers (S10.223). */
export const pairAxes = ({ a, b }: SystemComparison['style']): RadarAxis[] =>
  a.flatMap(({ axis, value }) => {
    const other = b.find(s => s.axis === axis);
    return other
      ? [{ t: LEAGUE_TEXTS().styleAxes[axis], a: value, b: other.value }]
      : [];
  });

/** The tiles of a record; `labels` name the wins of the first and the second. */
export const recordTiles = (
  r: PlayerRecord,
  [won, lost]: readonly [string, string],
) => [
  { label: COMPARE_TEXTS().games, value: r.games },
  { label: won, value: r.won },
  { label: COMPARE_TEXTS().draws, value: r.draws },
  { label: lost, value: r.lost },
];

/** The last games of the two: who won, by the score from the side of the first. */
export const meetingRows = (
  games: readonly MeetingGame[],
  [a, b]: readonly [string, string],
) =>
  games.map(g => {
    const t = COMPARE_TEXTS();
    const [lead, wins] =
      g.scoreA === g.scoreB
        ? [null, t.draw]
        : g.scoreA > g.scoreB
          ? [a, t.wonBy(a)]
          : [b, t.wonBy(b)];
    return {
      id: g.id,
      title: `${seasonLabel(String(g.season))} · ${LEAGUE_TEXTS().game(g.number)}`,
      playedAt: g.playedAt,
      link: `/games/details/${g.season}/${g.number}`,
      score: `${g.scoreA} : ${g.scoreB}`,
      result: !g.together
        ? wins
        : lead === null
          ? t.sameTeam.draw
          : lead === a
            ? t.sameTeam.won
            : t.sameTeam.lost,
    };
  });
