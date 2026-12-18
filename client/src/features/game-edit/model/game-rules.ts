import {
  gameRuleViolations,
  type EnumGameStatus,
  type GameToCheck,
} from '@sfl/schemas';

// The client has one more status than the API (`furture`, a placeholder card):
// it never reaches a form, so the rules treat it as a game that is not published

interface TeamToCheck {
  id: string;
  name: string;
}

type StatisticToCheck = GameToCheck['statistics'][number] & {
  // The player of the row, to name them in a message
  playerData?: { nickname?: string };
};

/**
 * The cross-field rules of a game (one captain per team, a position for every
 * player of a published game) are the ones the server checks: they come from
 * `@sfl/schemas`. This turns the broken rules into messages for the form, with
 * the name of the team or of the player.
 */
export function validateGameRules({
  status,
  season,
  teams,
  statistics,
}: {
  status: string;
  season?: number;
  teams: TeamToCheck[];
  statistics: StatisticToCheck[];
}): Map<string, string> {
  const errors = new Map<string, string>();
  const teamName = (id?: string) =>
    teams.find(team => team.id === id)?.name ?? 'Unknown team';
  const playerName = (id?: string) =>
    statistics.find(stat => stat.playerId === id)?.playerData?.nickname ??
    'Unknown player';

  const violations = gameRuleViolations({
    status: status as EnumGameStatus,
    season,
    teams,
    statistics,
  });

  for (const { rule, teamId, playerId } of violations) {
    switch (rule) {
      case 'captain':
        // A team without players is reported as "must have a player" elsewhere
        if (!statistics.some(stat => stat.teamId === teamId)) break;
        errors.set(
          `captain:${teamId}`,
          `Team ${teamName(teamId)} needs exactly one captain`,
        );
        break;
      case 'position':
        errors.set(
          `position:${playerId}`,
          `${playerName(playerId)} needs a position: a published game requires it`,
        );
        break;
      case 'team':
        errors.set(
          `team:${playerId}`,
          `${playerName(playerId)} plays for a team that is not in the game`,
        );
        break;
      case 'mvp-season':
        errors.set(
          'mvp-season',
          'MVP medals are given from the season S26/27: take them back or pick a later date',
        );
        break;
      case 'mvp-place':
        errors.set(
          `mvp-place:${playerId}`,
          `${playerName(playerId)} has a medal of MVP that another player has too`,
        );
        break;
      default: {
        // A new rule in @sfl/schemas must get its message here: compile error
        const unhandled: never = rule;
        throw new Error(`Unhandled rule of a game: ${String(unhandled)}`);
      }
    }
  }

  return errors;
}
