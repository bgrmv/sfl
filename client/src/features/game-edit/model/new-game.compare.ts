import { isEqual, pick, pickBy } from 'lodash-es';
import {
  GAME_ADDITIONS,
  type GameAdditions,
  type GameEvent,
} from '@sfl/schemas';
import {
  IPlayerStatisticDTO,
  TGameFinal,
  TPlayerStatisticFinal,
} from '@entities/game';
import { TTeamFinal } from '@entities/team';

// "Is the form changed": the game as it was loaded against the game as it is.

/** The fields of a row that count as a change. A new field is one line here. */
const STATISTIC_FIELDS = [
  'playerId',
  'teamId',
  'goalsByFoot',
  'goalsByHead',
  'goalsByPenalty',
  'goalsByOwn',
  'assists',
  'position',
  'positionDetail',
  'halves',
  'injuredInHalf',
  'isMVP',
  'isCaptain',
  'isDual',
] as const satisfies readonly (keyof IPlayerStatisticDTO)[];

const statisticView = (row: Partial<IPlayerStatisticDTO>) => ({
  ...pick(row, STATISTIC_FIELDS),
  // A row saved before the medals has none (S10.101)
  mvpPlace: row.mvpPlace ?? null,
});

/** Both sides go through this, so `undefined`, `null` and `''` do not differ. */
const gameView = (game: TGameFinal, teams: { id: string }[]) => ({
  id: game.id,
  kind: game.kind ?? 'league',
  number: game.number,
  season: game.season,
  playedAt: new Date(game.playedAt).getTime(),
  status: game.status,
  kornatovskyLink: game.kornatovskyLink?.trim() ?? '',
  kornatovskyNote: game.kornatovskyNote?.trim() ?? '',
  description: game.description?.trim() ?? '',
  storyAuthorId: game.storyAuthorId ?? null,
  staffNote: game.staffNote?.trim() ?? '',
  look: game.look ?? 'plain',
  halfTimeAfter: game.halfTimeAfter ?? null,
  finalScore: game.finalScore ?? null,
  fanIds: game.fanIds ?? [],
  teamIds: teams.map(team => team.id),
});

/** The order of the goals without what the server may add to a goal. */
const orderView = (events: readonly GameEvent[] | null | undefined) =>
  (events ?? []).map(e =>
    pick(e, [
      'n',
      'kind',
      'teamId',
      'authorId',
      'assistIds',
      'attack',
      'attackerId',
    ]),
  );

export const sameOrder = (
  a: readonly GameEvent[] | null | undefined,
  b: readonly GameEvent[] | null | undefined,
) => isEqual(orderView(a), orderView(b));

const additionView = (
  game: Partial<GameAdditions>,
): Required<GameAdditions> => ({
  kornatovskyLink: game.kornatovskyLink?.trim() ?? '',
  kornatovskyNote: game.kornatovskyNote?.trim() ?? '',
  description: game.description?.trim() ?? '',
  storyAuthorId: game.storyAuthorId ?? null,
  staffNote: game.staffNote?.trim() ?? '',
  fanIds: game.fanIds ?? [],
  look: game.look ?? 'plain',
});

/** The additions that differ from what the server sent last (S10.226): only they are sent. */
export function changedAdditions(
  initial: TGameFinal,
  actual: TGameFinal,
): GameAdditions {
  const before = additionView(initial);
  return pickBy(
    additionView(actual),
    (value, key) => !isEqual(value, before[key as keyof GameAdditions]),
  );
}

/** The game with the additions the server has: what is left differs in the confirmed part. */
export const withoutAdditions = (
  initial: TGameFinal,
  actual: TGameFinal,
): TGameFinal => ({
  ...actual,
  ...(Object.fromEntries(
    GAME_ADDITIONS.map(key => [key, initial[key]]),
  ) as Partial<TGameFinal>),
});

export function isNewGameChanged({
  initialGame,
  actualGame,
  actualTeams,
  actualStatistics,
  sendableEvents,
}: {
  initialGame: TGameFinal;
  actualGame: TGameFinal;
  actualTeams: TTeamFinal[];
  actualStatistics: TPlayerStatisticFinal[];
  /** The order the server would take; null while it is not complete: not a change to send yet. */
  sendableEvents?: readonly GameEvent[] | null;
}): boolean {
  return (
    (!!sendableEvents && !sameOrder(initialGame.events, sendableEvents)) ||
    !isEqual(
      gameView(initialGame, initialGame.teams),
      gameView(actualGame, actualTeams),
    ) ||
    // The order of the rows counts: it is the order of the lineup
    !isEqual(
      initialGame.statistics.map(statisticView),
      actualStatistics.map(statisticView),
    )
  );
}
