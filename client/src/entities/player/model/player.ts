import { EnumPlayerPosition, type PlayerDTO } from '@sfl/schemas';
import { TeamEnum } from '@shared/constants/team';

export interface PlayerBaseClient {
  id: string;
  number: number;
  avatar: string;
  isCaptain: boolean;
  nickname: string;
}

export interface PlayerStatsClient {
  totalGames: number;
  draws: number;
  lostGames: number;
  wonGames: number;
  maxWinStreak: number;
  maxLostStreak: number;
}

export type PlayerClient = PlayerBaseClient & PlayerStatsClient;
export type PlayerWithUserClient = PlayerClient & {
  user: {
    id: string;
    name: string;
    surname: string;
    /** The Google address the person signs in with (S8.19); admins only. */
    email?: string;
    /** The person has signed in with Google at least once; admins only. */
    hasGoogle?: boolean;
  };
};

// @deprecated
export type TChosenPlayer = Required<PlayerClient> & { team: TeamEnum | null };

// The shape of the API, declared once in @sfl/schemas
export interface IPlayerSettings {}
export type IPlayerDTO = PlayerDTO;
export type TPlayerFinal = IPlayerDTO & IPlayerSettings;
export { EnumPlayerPosition };
