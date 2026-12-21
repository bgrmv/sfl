import { saturdaysOfSeason } from '@sfl/domain';
import { EnumGameStatus } from './game-status';
import { IGameDTO } from './game';

/** The placeholder of a Saturday without a played game. */
export function placeholderCard({
  season,
  number,
  playedAt,
}: Pick<IGameDTO, 'season' | 'number' | 'playedAt'>): IGameDTO {
  return {
    id: `game-card-${season}-${number}`,
    number,
    season,
    teams: [],
    playedAt,
    status: EnumGameStatus.Furture,
    statistics: [],
    kornatovskyLink: '',
    kornatovskyNote: '',
    description: '',
    storyAuthor: '',
  };
}

/** Every Saturday of the season: the played game or a placeholder. */
export function buildSeasonCards(
  games: IGameDTO[],
  season: number,
): IGameDTO[] {
  // The calendar of the league (@sfl/domain), as a local date: the card shows the calendar day
  return saturdaysOfSeason(season).map((day, i) => {
    const number = i + 1;
    const playedAt = new Date(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate(),
    );
    return (
      games.find(game => game.number === number) ??
      placeholderCard({ season, number, playedAt })
    );
  });
}
