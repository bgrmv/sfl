import {
  GAME_RULE_MESSAGES,
  HALVES_RULE_MESSAGES,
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
  playerData?: { displayName?: string; wholeName?: string };
};

/**
 * The cross-field rules of a game (one captain per team, a position for every
 * player of a published game) are the ones the server checks: they come from
 * `@sfl/schemas`. This turns the broken rules into messages for the form, with
 * the name of the team or of the player.
 */
export function validateGameRules({
  status,
  kind,
  season,
  halfTimeAfter,
  events,
  teams,
  statistics,
}: {
  status: string;
  kind?: GameToCheck['kind'];
  season?: number;
  halfTimeAfter?: number | null;
  /** The order of the goals: required to publish a game S26/27 with goals (P-09). */
  events?: readonly unknown[] | null;
  teams: TeamToCheck[];
  statistics: StatisticToCheck[];
}): Map<string, string> {
  const errors = new Map<string, string>();
  const teamName = (id?: string) =>
    teams.find(team => team.id === id)?.name ?? 'Unknown team';
  // Only the wizard of the admin asks: the whole name (S10.95)
  const playerName = (id?: string) => {
    const player = statistics.find(stat => stat.playerId === id)?.playerData;
    return player?.wholeName ?? player?.displayName ?? 'Unknown player';
  };

  const violations = gameRuleViolations({
    status: status as EnumGameStatus,
    kind,
    season,
    halfTimeAfter,
    events,
    teams,
    statistics,
  });

  for (const { rule, teamId, playerId, half, count } of violations) {
    switch (rule) {
      case 'captain':
        // A team without players is reported as "must have a player" elsewhere
        if (!statistics.some(stat => stat.teamId === teamId)) break;
        errors.set(
          `captain:${teamId}`,
          `Team ${teamName(teamId)} needs exactly one captain`,
        );
        break;
      case 'captain-transfer':
        errors.set(
          `captain-transfer:${playerId}`,
          `${playerName(playerId)} is a captain: a captain cannot be a transfer player`,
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
      // Asked for the vote only: the required items of the wizard say it (S10.157), and a game
      // published without an MVP is not broken
      case 'mvp-missing':
        break;
      // The fans (S10.141): the server checks that a fan does not play, it knows the accounts
      case 'fan-twice':
        errors.set('fan-twice', GAME_RULE_MESSAGES['fan-twice']);
        break;
      // The checks of the halves of a game S26/27 (docs/specs/halves.md)
      case 'P-01':
      case 'P-02':
      case 'P-09':
        errors.set(rule, HALVES_RULE_MESSAGES[rule]);
        break;
      case 'P-03':
      case 'P-04':
      case 'P-05':
      case 'P-06':
      case 'P-07':
      case 'P-08':
        errors.set(
          `${rule}:${playerId}`,
          `${playerName(playerId)}: ${HALVES_RULE_MESSAGES[rule].toLowerCase()}`,
        );
        break;
      case 'P-10':
        errors.set(
          `${rule}:${teamId}:${half}`,
          `Team ${teamName(teamId)} ${
            count ? `has ${count} goalkeepers` : 'has no goalkeeper'
          } in the ${half === 1 ? '1st' : '2nd'} half: one per team in each half`,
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
