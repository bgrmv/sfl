import { confirmationRefusal, gameAuthor, openTodos } from '@sfl/domain';
import {
  gameRuleViolations,
  hasPositions,
  isHalvesSeason,
  transferPlayerIds,
} from '@sfl/schemas';
import { EnumGameStatus, type IGameDTO } from '@entities/game';

/** What the confirming person looks at: the rules of a published game (GLOSSARY, S3.13). */
export function checklistOf(game: IGameDTO): { text: string; ok: boolean }[] {
  const violations = gameRuleViolations({
    status: EnumGameStatus.Published,
    season: game.season,
    halfTimeAfter: game.halfTimeAfter,
    events: game.events,
    teams: game.teams,
    statistics: game.statistics,
  });
  const broken = (rule: string) => violations.some(v => v.rule === rule);
  return [
    { text: 'Both teams are in the game', ok: game.teams.length === 2 },
    { text: 'Each team has exactly one captain', ok: !broken('captain') },
    // Positions exist from S26/27 only (S10.127)
    ...(hasPositions(game.season)
      ? [
          {
            text: 'Every player has a position',
            ok: !broken('P-03') && !broken('team'),
          },
          // Two goalkeepers (P-10, S10.130)
          {
            text: 'One goalkeeper in each team, each half',
            ok: !broken('P-10'),
          },
        ]
      : []),
    // From S26/27 (S10.104), and with a transfer in every season (S10.118): the half-time,
    // the goal order and who played which half
    ...(isHalvesSeason(game.season) || transferPlayerIds(game.statistics).size
      ? [
          {
            text: 'The goal order is complete',
            ok: !broken('P-09'),
          },
          {
            text: 'The half-time is marked, every half has its players',
            ok: !violations.some(
              v =>
                v.rule.startsWith('P-') &&
                v.rule !== 'P-03' &&
                v.rule !== 'P-09' &&
                v.rule !== 'P-10',
            ),
          },
        ]
      : []),
    { text: 'The game has players', ok: game.statistics.length > 0 },
    // MVP is optional (S10.97): nobody may be MVP, so it is no check here
    {
      text: openTodos(game.todos)
        ? `The to-do list is done: ${openTodos(game.todos)} open`
        : 'The to-do list is done',
      ok: openTodos(game.todos) === 0,
    },
  ];
}

/**
 * A game that waits for this person: it passes the checklist and he may confirm it now (his
 * own draft to send to review, or a game on review he has not confirmed, S10.142).
 */
export function waitsFor(game: IGameDTO, accountId: string | undefined) {
  return (
    !!accountId &&
    confirmationRefusal(game, accountId) === null &&
    checklistOf(game).every(c => c.ok)
  );
}

/** A saved game: a week without a record (a placeholder of the season) is not one. */
export function isSaved(game: IGameDTO) {
  return ['new', 'draft', 'review', 'published', 'skipped'].includes(
    game.status,
  );
}

/** A game with the confirmation of this person: "Confirmed by me". */
export function confirmedBy(game: IGameDTO, accountId: string | undefined) {
  return (
    !!accountId &&
    (game.status === EnumGameStatus.Draft ||
      game.status === EnumGameStatus.Review ||
      game.status === EnumGameStatus.Published) &&
    !!game.confirmations?.some(c => c.accountId === accountId)
  );
}

/** Who created the game; a game saved before `createdBy` has the first of its editors. */
export function authorOf(game: IGameDTO): string | undefined {
  return gameAuthor(game);
}

/** Not published yet: a draft its creator still fills, or a game on review (S10.142). */
export function isOnReview(game: IGameDTO) {
  return (
    game.status === EnumGameStatus.Draft ||
    game.status === EnumGameStatus.Review
  );
}

/** "My pending": I created it, it waits for my vote or for the vote of another person. */
export function isMyPending(game: IGameDTO, accountId: string | undefined) {
  return !!accountId && isOnReview(game) && authorOf(game) === accountId;
}

/** "To confirm": somebody else created it and sent it to review, I have not confirmed it yet. */
export function isToConfirm(game: IGameDTO, accountId: string | undefined) {
  return (
    !!accountId &&
    game.status === EnumGameStatus.Review &&
    authorOf(game) !== accountId &&
    !confirmedBy(game, accountId)
  );
}
