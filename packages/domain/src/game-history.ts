import type { GameEventKind, GoalAttack } from '@sfl/schemas';

/**
 * The versions of a game and what changed between them (GLOSSARY: Версия матча, Что
 * изменилось; S10.158). A version is one sitting of one person, not one autosave.
 */

/** A pause longer than this ends the sitting: the next change begins a new version. */
export const HISTORY_PAUSE_MS = 30 * 60 * 1000;
/** The most versions a game keeps; the oldest go first. */
export const HISTORY_LIMIT = 50;

/** A goal of the order; its number is its place in the list. */
export interface VersionGoal {
  kind: GameEventKind;
  teamId: string;
  authorId: string;
  assistIds: string[];
  /** Only a penalty and an own goal have them (S10.222). */
  attack?: GoalAttack;
  attackerId?: string;
}

/** A row of the statistics; zero, `false` and `null` are left out, so a version stays small. */
export interface VersionRow {
  playerId: string;
  teamId: string;
  goalsByFoot?: number;
  goalsByHead?: number;
  goalsByPenalty?: number;
  goalsByOwn?: number;
  assists?: number;
  isMVP?: boolean;
  mvpPlace?: number;
  isDual?: boolean;
  isCaptain?: boolean;
  injuredInHalf?: number;
  /** `DEF · DS`. */
  position?: string;
  /** The position in each half: '' played without a position, `null` not played. */
  halves?: (string | null)[];
}

/** What a version remembers of the game. */
export interface VersionContent {
  number: number;
  season: number;
  playedAt: string;
  skipped: boolean;
  teams: { id: string; colour: string | null }[];
  halfTimeAfter: number | null;
  statistics: VersionRow[];
  goals: VersionGoal[];
  /** Fingerprints of the texts and lists that are not copied: they only tell a change. */
  marks: Record<string, string>;
}

/** The game as it is stored or sent, as far as a version reads it. */
export interface GameToRemember {
  number: number;
  season: number;
  playedAt: Date | string;
  status?: string;
  teams?: readonly { id: string; color?: string | null }[];
  statistics?: readonly {
    playerId: string;
    teamId: string;
    goalsByFoot?: number;
    goalsByHead?: number;
    goalsByPenalty?: number;
    goalsByOwn?: number;
    assists?: number;
    isMVP?: boolean;
    mvpPlace?: number | null;
    isDual?: boolean;
    isCaptain?: boolean;
    injuredInHalf?: number | null;
    position?: string | null;
    positionDetail?: string | null;
    halves?:
      | readonly ({
          position?: string | null;
          positionDetail?: string | null;
        } | null)[]
      | null;
  }[];
  events?: readonly (Omit<VersionGoal, 'assistIds'> & {
    assistIds?: readonly string[];
  })[];
  halfTimeAfter?: number | null;
  marks?: Record<string, string>;
}

export interface GameVersion {
  /** Grows by one, never used again for another version that was voted for. */
  n: number;
  /** The account that made it; `null`: the game as it was before its history began. */
  by: string | null;
  startedAt: string;
  /** The last change of the sitting. */
  at: string;
  /** Voted for or revoked: the next change begins a new version. */
  closed?: boolean;
  content: VersionContent;
}

/** The version a person voted for last: the point his changes are counted from. */
export interface VersionVote {
  accountId: string;
  n: number;
}

export type ChangeValue = string | number | boolean | VersionGoal | null;

/** One change: the place (a player, a team, a goal or the game itself), the field, was, is. */
export interface GameChange {
  field: string;
  playerId?: string;
  teamId?: string;
  /** The number of the goal in the order. */
  goal?: number;
  before: ChangeValue;
  after: ChangeValue;
}

const ROW_NUMBERS = [
  'goalsByFoot',
  'goalsByHead',
  'goalsByPenalty',
  'goalsByOwn',
  'assists',
] as const;

const positionText = (
  p: { position?: string | null; positionDetail?: string | null } | null,
): string => [p?.position, p?.positionDetail].filter(Boolean).join(' · ');

/** The part of a game a version keeps, always written in the same way. */
export function versionContent(game: GameToRemember): VersionContent {
  return {
    number: game.number,
    season: game.season,
    playedAt: new Date(game.playedAt).toISOString(),
    skipped: game.status === 'skipped',
    teams: (game.teams ?? []).map(t => ({
      id: t.id,
      colour: t.color ?? null,
    })),
    halfTimeAfter: game.halfTimeAfter ?? null,
    statistics: (game.statistics ?? []).map(r => {
      const row: VersionRow = { playerId: r.playerId, teamId: r.teamId };
      for (const key of ROW_NUMBERS) if (r[key]) row[key] = r[key];
      if (r.isMVP) row.isMVP = true;
      if (r.mvpPlace) row.mvpPlace = r.mvpPlace;
      if (r.isDual) row.isDual = true;
      if (r.isCaptain) row.isCaptain = true;
      if (r.injuredInHalf) row.injuredInHalf = r.injuredInHalf;
      if (r.halves?.length) {
        // The starting position is derived from the halves (ADR 0031)
        row.halves = [r.halves[0] ?? null, r.halves[1] ?? null].map(half =>
          half ? positionText(half) : null,
        );
      } else if (positionText(r)) row.position = positionText(r);
      return row;
    }),
    goals: (game.events ?? []).map(e => ({
      kind: e.kind,
      teamId: e.teamId,
      authorId: e.authorId,
      assistIds: [...(e.assistIds ?? [])],
      ...(e.attack ? { attack: e.attack } : {}),
      ...(e.attackerId ? { attackerId: e.attackerId } : {}),
    })),
    marks: Object.fromEntries(
      Object.entries(game.marks ?? {}).filter(([, mark]) => mark),
    ),
  };
}

const halvesOfRow = (row: VersionRow): (string | null)[] =>
  row.halves ?? [row.position ?? '', row.position ?? ''];

function rowChanges(a: VersionRow, b: VersionRow): GameChange[] {
  const changes: GameChange[] = [];
  const add = (field: string, before: ChangeValue, after: ChangeValue) => {
    if (before === after) return;
    changes.push({
      field,
      playerId: b.playerId,
      teamId: b.teamId,
      before,
      after,
    });
  };
  add('isCaptain', !!a.isCaptain, !!b.isCaptain);
  add('isDual', !!a.isDual, !!b.isDual);
  for (const key of ROW_NUMBERS) add(key, a[key] ?? 0, b[key] ?? 0);
  add('isMVP', !!a.isMVP, !!b.isMVP);
  add('mvpPlace', a.mvpPlace ?? null, b.mvpPlace ?? null);
  add('injuredInHalf', a.injuredInHalf ?? null, b.injuredInHalf ?? null);
  if (a.halves || b.halves) {
    const [a1, a2] = halvesOfRow(a);
    const [b1, b2] = halvesOfRow(b);
    add('half1', a1, b1);
    add('half2', a2, b2);
  } else add('position', a.position ?? null, b.position ?? null);
  return changes;
}

function squadChanges(
  before: readonly VersionRow[],
  after: readonly VersionRow[],
): GameChange[] {
  const changes: GameChange[] = [];
  const rowsOf = (rows: readonly VersionRow[], playerId: string) =>
    rows.filter(r => r.playerId === playerId);
  const kept = new Set<VersionRow>();
  for (const row of after) {
    const was = rowsOf(before, row.playerId);
    let old = was.find(r => r.teamId === row.teamId);
    // One row then and now: the player went to the other team, he did not leave and come
    if (!old && was.length === 1 && rowsOf(after, row.playerId).length === 1) {
      old = was[0];
    }
    if (old) kept.add(old);
    if (old?.teamId !== row.teamId) {
      changes.push({
        field: 'team',
        playerId: row.playerId,
        before: old?.teamId ?? null,
        after: row.teamId,
      });
    }
    changes.push(
      ...rowChanges(
        old ?? {
          playerId: row.playerId,
          teamId: row.teamId,
          // A new row in halves played none of them before
          ...(row.halves ? { halves: [null, null] } : {}),
        },
        row,
      ),
    );
  }
  for (const row of before) {
    if (kept.has(row)) continue;
    changes.push({
      field: 'team',
      playerId: row.playerId,
      before: row.teamId,
      after: null,
    });
  }
  return changes;
}

const sameGoal = (a: VersionGoal, b: VersionGoal) =>
  a.kind === b.kind &&
  a.teamId === b.teamId &&
  a.authorId === b.authorId &&
  a.attack === b.attack &&
  a.attackerId === b.attackerId &&
  [...a.assistIds].sort().join() === [...b.assistIds].sort().join();

/** The equal start and end are put aside, so a goal put in the middle does not touch the rest. */
function goalChanges(
  before: readonly VersionGoal[],
  after: readonly VersionGoal[],
): GameChange[] {
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    sameGoal(before[start], after[start])
  ) {
    start++;
  }
  let end = 0;
  while (
    end < before.length - start &&
    end < after.length - start &&
    sameGoal(before[before.length - 1 - end], after[after.length - 1 - end])
  ) {
    end++;
  }
  const was = before.slice(start, before.length - end);
  const is = after.slice(start, after.length - end);
  const changes: GameChange[] = [];
  for (let i = 0; i < Math.max(was.length, is.length); i++) {
    if (was[i] && is[i] && sameGoal(was[i], is[i])) continue;
    changes.push({
      field: 'goal',
      goal: start + i + 1,
      before: was[i] ?? null,
      after: is[i] ?? null,
    });
  }
  return changes;
}

/** What differs between two versions; the order of the rows does not count. */
export function gameChanges(
  before: VersionContent,
  after: VersionContent,
): GameChange[] {
  const changes: GameChange[] = [];
  for (const field of [
    'number',
    'season',
    'playedAt',
    'skipped',
    'halfTimeAfter',
  ] as const) {
    if (before[field] !== after[field]) {
      changes.push({ field, before: before[field], after: after[field] });
    }
  }
  const firstWas = before.teams[0]?.id ?? null;
  const firstIs = after.teams[0]?.id ?? null;
  if (firstWas !== firstIs) {
    changes.push({ field: 'firstTeam', before: firstWas, after: firstIs });
  }
  for (const team of after.teams) {
    const was = before.teams.find(t => t.id === team.id);
    if (was && was.colour !== team.colour) {
      changes.push({
        field: 'colour',
        teamId: team.id,
        before: was.colour,
        after: team.colour,
      });
    }
  }
  changes.push(...squadChanges(before.statistics, after.statistics));
  changes.push(...goalChanges(before.goals, after.goals));
  const marks = new Set([
    ...Object.keys(before.marks ?? {}),
    ...Object.keys(after.marks ?? {}),
  ]);
  for (const field of marks) {
    if (before.marks?.[field] !== after.marks?.[field]) {
      changes.push({ field, before: null, after: null });
    }
  }
  return changes;
}

const same = (a: VersionContent, b: VersionContent) =>
  gameChanges(a, b).length === 0;

/**
 * The history after a save: the last version goes on, or a new one begins (another person, a
 * vote or a revoke since, a pause). The same list when the save changed nothing. `pinned` are the
 * versions of the last votes: they stay when the oldest are dropped.
 */
export function recordVersion(
  history: readonly GameVersion[],
  save: { content: VersionContent; by: string; at: string },
  pinned: readonly number[] = [],
): readonly GameVersion[] {
  const last = history.at(-1);
  if (last && same(last.content, save.content)) return history;

  if (
    last &&
    !last.closed &&
    last.by === save.by &&
    Date.parse(save.at) - Date.parse(last.at) <= HISTORY_PAUSE_MS
  ) {
    const earlier = history.slice(0, -1);
    const previous = earlier.at(-1);
    // He took everything back: nothing is left of the sitting
    if (previous && same(previous.content, save.content)) return earlier;
    return [...earlier, { ...last, at: save.at, content: save.content }];
  }

  const next = [
    ...history,
    {
      n: (last?.n ?? 0) + 1,
      by: save.by,
      startedAt: save.at,
      at: save.at,
      content: save.content,
    },
  ];
  while (next.length > HISTORY_LIMIT) {
    const oldest = next.findIndex(v => !pinned.includes(v.n));
    next.splice(oldest === -1 || oldest === next.length - 1 ? 0 : oldest, 1);
  }
  return next;
}

/** After a vote or a revoke the last version is not changed any more. */
export function closeVersion(history: readonly GameVersion[]): GameVersion[] {
  return history.map((v, i) =>
    i === history.length - 1 ? { ...v, closed: true } : v,
  );
}

/** The last votes after one more: a person has one point, his newest vote. */
export function latestVotes(
  votes: readonly VersionVote[],
  accountId: string,
  n: number,
): VersionVote[] {
  return [...votes.filter(v => v.accountId !== accountId), { accountId, n }];
}

/** Each version with its changes against the one before it; `null` for the first one kept. */
export function versionSteps(
  history: readonly GameVersion[],
): { version: GameVersion; changes: GameChange[] | null }[] {
  return history.map((version, i) => ({
    version,
    changes: i ? gameChanges(history[i - 1].content, version.content) : null,
  }));
}

const placeKey = (c: GameChange) =>
  [c.field, c.playerId ?? '', c.teamId ?? '', c.goal ?? ''].join('|');

/**
 * What changed since the version `n`, each line with who changed it last and in which version;
 * `null` when that version is not kept.
 */
export function changesSince(
  history: readonly GameVersion[],
  n: number,
): (GameChange & { by: string | null; n: number })[] | null {
  const from = history.findIndex(v => v.n === n);
  if (from === -1) return null;
  const last = history[history.length - 1];
  const steps = versionSteps(history)
    .slice(from + 1)
    .reverse();
  return gameChanges(history[from].content, last.content).map(change => {
    const key = placeKey(change);
    const step =
      steps.find(s => s.changes?.some(c => placeKey(c) === key)) ??
      // The number of a goal moves with the goals before it, a row with its team
      steps.find(s =>
        s.changes?.some(
          c => c.field === change.field && c.playerId === change.playerId,
        ),
      );
    const version = step?.version ?? last;
    return { ...change, by: version.by, n: version.n };
  });
}
