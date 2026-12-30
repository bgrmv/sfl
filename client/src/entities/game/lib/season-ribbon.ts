import { isSameDay } from 'date-fns';
import { EnumTeamColor } from '@entities/team/@x/game';
import { nextSaturday } from '@shared/lib/dates/saturdays';
import type { RibbonCell } from '@shared/ui/kit';
import { EnumGameStatus } from '../model/game-status';
import type { IGameDTO } from '../model/game';
import { buildSeasonCards } from '../model/season-cards';
import { teamLabels } from './team-label';
import { dayText, monthTitle } from '@shared/lib/dates';

/**
 * The season as a ribbon of Saturdays: a played game with its score and winner, a draft,
 * the next Saturday, planned ones, and past Saturdays that have no record.
 */
export function seasonRibbon(
  games: readonly IGameDTO[],
  season: number,
  today: Date,
  nameOf: (playerId: string) => string | undefined = () => undefined,
  /** The skipped weeks as everybody reads them: a visitor gets no games of them (S10.32). */
  skipped: readonly number[] = [],
): RibbonCell[] {
  const next = nextSaturday(today);
  // Placeholders already in the store are dropped: the cards are rebuilt from real games
  const real = games.filter(g => g.status !== EnumGameStatus.Furture);

  return buildSeasonCards([...real], season).map(card => {
    const base = {
      number: card.number,
      date: dayText(card.playedAt),
      month: monthTitle(card.playedAt),
    };

    if (card.status === EnumGameStatus.Published) {
      const m = card.metadata ?? {};
      const at = card.teams.findIndex(t => t.id === m.teamWon);
      const team = at >= 0 ? card.teams[at] : undefined;
      // The cell is narrow: it shows the nickname of the captain, the title says "Team <name>"
      const winner = team && teamLabels(card, nameOf).get(team.id);
      const captain = card.statistics.find(
        s => s.teamId === team?.id && s.isCaptain,
      );
      const name = captain && nameOf(captain.playerId);
      return {
        ...base,
        state: 'played' as const,
        score: `${m.scoreFirstDraft ?? 0}:${m.scoreSecondDraft ?? 0}`,
        mark: (name || team?.name) ?? '=',
        ...(winner ? { winner } : {}),
        ...(captain ? { captain: captain.playerId } : {}),
        side: team ? sideOf(team.color, at) : null,
        link: `/games/details/${season}/${card.number}`,
      };
    }
    if (
      card.status === EnumGameStatus.Skipped ||
      (card.status === EnumGameStatus.Furture && skipped.includes(card.number))
    ) {
      return {
        ...base,
        state: 'skipped' as const,
        score: null,
        mark: 'skip',
        link: null,
      };
    }
    if (card.status !== EnumGameStatus.Furture) {
      return {
        ...base,
        state: 'draft' as const,
        score: null,
        mark: 'waiting',
        link: `/games/details/${season}/${card.number}`,
      };
    }
    const state = isSameDay(card.playedAt, next)
      ? ('next' as const)
      : card.playedAt > today
        ? ('future' as const)
        : ('missed' as const);
    return { ...base, state, score: null, mark: '', link: null };
  });
}

/** The colour of the cell is the colour of the team, not its place (S10.181): 0 yellow, 1 red. */
function sideOf(color: string | null | undefined, place: number): 0 | 1 {
  if (color === EnumTeamColor.Red) return 1;
  if (color === EnumTeamColor.Yellow || color === EnumTeamColor.White) return 0;
  return place === 0 ? 0 : 1;
}
