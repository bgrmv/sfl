import { inject, Service } from '@angular/core';
import { IPlayerDTO, TPlayerFinal } from '../model/player';
import {
  playerProfileSchema,
  playerSchema,
  playerSeasonGamesSchema,
  playersCompareSchema,
  playersSchema,
  seasonsDraftsSchema,
  shownBirthdaysSchema,
  statsRangeSchema,
  tournamentEntrantsSchema,
  type CropInput,
  type PlayerProfileDTO,
  type PlayersCompareDTO,
  type PlayerSeasonGamesDTO,
  type SeasonDrafts,
  type ShownBirthdayDTO,
  type StatsRangeDTO,
  type TournamentEntrants,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { PersonDirectory } from '@shared/ui/kit';
import { Observable, map, tap } from 'rxjs';

export type PlayersResponse = {
  players: IPlayerDTO[];
  page: number;
};

@Service({ autoProvided: false })
export class PlayersService {
  #httpService = inject(HttpService);
  /** Every answer with players tells the names their hints (S10.95). */
  #people = inject(PersonDirectory);

  findOne(id: string): Observable<IPlayerDTO> {
    return this.#httpService.get<unknown>(`players/${id}`).pipe(
      checkedResponse(playerSchema, 'GET players/:id'),
      map(player => player as IPlayerDTO),
      tap(player => this.#people.learn([player])),
    );
  }

  find(ids?: string, includeMetadata = false): Observable<TPlayerFinal[]> {
    return this.#httpService
      .get<unknown, { ids?: string; includeMetadata: boolean }>('players', {
        ...(ids ? { ids } : {}),
        includeMetadata,
      })
      .pipe(
        checkedResponse(playersSchema, 'GET players'),
        map(players => players as TPlayerFinal[]),
        tap(players => this.#people.learn(players)),
      );
  }

  /** The statistics of a period, round to round; no ends is the whole career (S10.30). */
  range(query: {
    from?: string;
    to?: string;
    drafts?: '1';
  }): Observable<StatsRangeDTO> {
    return this.#httpService
      .get<unknown, { from?: string; to?: string; drafts?: '1' }>(
        'stats/players',
        query,
      )
      .pipe(
        checkedResponse(statsRangeSchema, 'GET stats/players'),
        tap(range => this.#people.learn(range.players)),
      );
  }

  /** The points of each game of a player in a season, its end year (S10.163). */
  seasonGames(id: string, season: string): Observable<PlayerSeasonGamesDTO> {
    return this.#httpService
      .get<unknown, { season: string }>(`stats/players/${id}/games`, { season })
      .pipe(
        checkedResponse(playerSeasonGamesSchema, 'GET stats/players/:id/games'),
      );
  }

  /** The radar, the positions and colours, the opponents and allies: a season or `all` (S10.58). */
  profile(id: string, season: string): Observable<PlayerProfileDTO> {
    return this.#httpService
      .get<unknown, { season: string }>(`stats/players/${id}/profile`, {
        season,
      })
      .pipe(
        checkedResponse(playerProfileSchema, 'GET stats/players/:id/profile'),
      );
  }

  /** Two players side by side: together, against each other, as captains (S10.59). */
  compare(a: string, b: string, season: string): Observable<PlayersCompareDTO> {
    return this.#httpService
      .get<unknown, { a: string; b: string; season: string }>('stats/compare', {
        a,
        b,
        season,
      })
      .pipe(checkedResponse(playersCompareSchema, 'GET stats/compare'));
  }

  /** The wins of each draft in every season (S10.193). */
  seasonDrafts(): Observable<SeasonDrafts[]> {
    return this.#httpService
      .get<unknown>('stats/seasons')
      .pipe(checkedResponse(seasonsDraftsSchema, 'GET stats/seasons'));
  }

  /** The photo of a player for who has none in the account (S15.4). */
  setPhoto(
    id: string,
    file: File,
    crop: CropInput,
  ): Observable<{ photo: string }> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('crop', JSON.stringify(crop));
    return this.#httpService.upload(`players/${id}/photo`, form);
  }

  removePhoto(id: string): Observable<{ photo: null }> {
    return this.#httpService.delete(`players/${id}/photo`);
  }

  /** The birthdays of the coming week, of the players who agreed (S10.180). */
  birthdays(): Observable<ShownBirthdayDTO[]> {
    return this.#httpService
      .get<unknown>('players/birthdays')
      .pipe(checkedResponse(shownBirthdaysSchema, 'GET players/birthdays'));
  }

  /** The entrants of the captains tournament of a season (S10.138). */
  tournamentEntrants(season: number): Observable<TournamentEntrants> {
    return this.#httpService
      .get<unknown>(`players/tournament/${season}`)
      .pipe(
        checkedResponse(
          tournamentEntrantsSchema,
          'GET players/tournament/:season',
        ),
      );
  }

  /** The player joins (or leaves) the captains tournament of a season; the answer is the entrants. */
  setTournament(
    id: string,
    season: number,
    plays: boolean,
  ): Observable<TournamentEntrants> {
    const url = `players/${id}/tournament/${season}`;
    const request = plays
      ? this.#httpService.put<unknown>(url, {})
      : this.#httpService.delete<unknown>(url);
    return request.pipe(
      checkedResponse(
        tournamentEntrantsSchema,
        `${plays ? 'PUT' : 'DELETE'} ${url}`,
      ),
    );
  }

  create(player: IPlayerDTO): Observable<IPlayerDTO[]> {
    return this.#httpService.post<
      { players: SetOptional<IPlayerDTO, 'id'>[] },
      IPlayerDTO[]
    >('players', { players: [player] });
  }

  public delete(id: string): Observable<IPlayerDTO | null> {
    return this.#httpService.delete<IPlayerDTO | null>(`players/${id}`);
  }

  /** The person leaves, the games stay (S8.4): the answer is the player without personal data. */
  anonymize(id: string): Observable<IPlayerDTO> {
    return this.#httpService.post<unknown, IPlayerDTO>(
      `players/${id}/anonymize`,
    );
  }

  patch(
    id: string,
    partialPlayer: Partial<IPlayerDTO>,
  ): Observable<IPlayerDTO | null> {
    return this.#httpService.patch<Partial<IPlayerDTO>, IPlayerDTO | null>(
      `players/${id}`,
      partialPlayer,
    );
  }
}
