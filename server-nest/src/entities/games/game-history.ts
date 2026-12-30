import { createHash } from 'node:crypto';
import { versionContent, type GameVersion } from '@sfl/domain';
import type { GameVersionRecord, IGame } from './game.schema';

/** The texts and the lists of accounts a version does not copy: only a fingerprint (S10.158). */
const MARKED = [
  'kornatovskyLink',
  'kornatovskyNote',
  'description',
  'storyAuthorId',
  'staffNote',
  'skipReason',
  'fanIds',
] as const;

const fingerprint = (value: unknown): string => {
  const text = Array.isArray(value)
    ? value.map(String).sort().join()
    : String(value ?? '');
  return text
    ? createHash('sha256').update(text).digest('hex').slice(0, 16)
    : '';
};

/** The game as a version keeps it: a document of Mongoose or the plain game. */
export function contentOf(game: IGame) {
  // Plain JSON: the ids of the players and the teams are strings, as the rules expect
  const { teams, statistics, events } = JSON.parse(
    JSON.stringify({
      teams: game.teams,
      statistics: game.statistics,
      events: game.events,
    }),
  );
  return versionContent({
    number: game.number,
    season: game.season,
    playedAt: game.playedAt,
    status: game.status,
    halfTimeAfter: game.halfTimeAfter,
    teams,
    statistics,
    events,
    marks: {
      ...Object.fromEntries(
        MARKED.map(field => [field, fingerprint(game[field])]),
      ),
      // A plain look is no mark, as in the versions made before S10.230
      ...(game.look &&
        game.look !== 'plain' && { look: fingerprint(game.look) }),
      // Only when there is one: a version made before S10.85 has no such mark
      ...(game.finalScore?.length && {
        finalScore: fingerprint(game.finalScore.map(n => n ?? '-').join(':')),
      }),
    },
  });
}

export const versionOf = (record: GameVersionRecord): GameVersion => ({
  n: record.n,
  by: record.by ?? null,
  startedAt: record.startedAt.toISOString(),
  at: record.at.toISOString(),
  ...(record.closed ? { closed: true } : {}),
  content: record.content,
});

export const recordOf = (version: GameVersion): GameVersionRecord => ({
  ...version,
  startedAt: new Date(version.startedAt),
  at: new Date(version.at),
});
