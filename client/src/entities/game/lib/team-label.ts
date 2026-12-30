import { teamColorLabel } from '@entities/team/@x/game';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
interface GameWithTeams {
  teams: readonly { id: string; name: string; color?: string | null }[];
  statistics: readonly {
    playerId: string;
    teamId: string;
    isCaptain?: boolean;
  }[];
  metadata?: {
    scoreFirstDraft?: number;
    scoreSecondDraft?: number;
    captainFirstDraft?: string | null;
  } | null;
  /** The people the list of the players does not know (S10.229). */
  invited?: readonly { id: string; name: string }[] | null;
}

/**
 * The names of the teams of a game as the league says them (GLOSSARY: Команда, S10.97):
 * "Team <nickname of the captain>"; its colour ("Yellow", "Red") when it has no captain or the
 * names are not loaded yet (owner 2026-12-19). The names BMW and HONDA stay in the data only.
 */
export function teamLabels(
  game: GameWithTeams,
  nameOf: (playerId: string) => string | undefined,
): Map<string, string> {
  const { teamPrefix } = LEAGUE_TEXTS();
  return new Map(
    game.teams.map((team, place) => {
      const captain = captainOf(game, team.id);
      const name =
        captain &&
        (nameOf(captain) ?? game.invited?.find(i => i.id === captain)?.name);
      return [
        team.id,
        name ? `${teamPrefix}${name}` : teamColorLabel(team.color, place),
      ];
    }),
  );
}

/** The player id of the captain of a team. */
export const captainOf = (
  game: Pick<GameWithTeams, 'statistics'>,
  teamId: string | undefined,
) => game.statistics.find(s => s.teamId === teamId && s.isCaptain)?.playerId;

export interface ScoreSides {
  a: string;
  /** The captains of the two teams: player ids. */
  aId?: string;
  score: string;
  b: string;
  bId?: string;
}

/**
 * The score with the teams around it, `Team Gromov 3 : 1 Team Romanenko`: the team of the
 * first captain comes first, as the score of the metadata does.
 */
export function scoreSides(
  game: GameWithTeams,
  nameOf: (playerId: string) => string | undefined,
): ScoreSides {
  const labels = teamLabels(game, nameOf);
  const meta = game.metadata ?? {};
  const first =
    game.statistics.find(s => s.playerId === meta.captainFirstDraft)?.teamId ??
    game.teams[0]?.id;
  const second = game.teams.find(t => t.id !== first)?.id;
  const name = (id: string | undefined) => (id && labels.get(id)) || '?';
  const captain = (id: string | undefined) => captainOf(game, id);
  return {
    a: name(first),
    aId: captain(first),
    score: `${meta.scoreFirstDraft ?? 0} : ${meta.scoreSecondDraft ?? 0}`,
    b: name(second),
    bId: captain(second),
  };
}

/** The same in one string, to sort by and for a screen reader. */
export function scoreLine(
  game: GameWithTeams,
  nameOf: (playerId: string) => string | undefined,
): string {
  const { a, score, b } = scoreSides(game, nameOf);
  return `${a} ${score} ${b}`;
}
