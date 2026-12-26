// Cross-import allowed for `game` only: a game holds its teams (ADR 0016).
export type { ITeamDTO } from '../model/team';
export { teamColorLabel, teamColorVar } from '../lib/team-color';
export { EnumTeamColor } from '../model/team-color';
