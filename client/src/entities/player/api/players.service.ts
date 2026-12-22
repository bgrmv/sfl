import { inject, Service } from '@angular/core';
import { IPlayerDTO, TPlayerFinal } from '../model/player';
import {
  playerSchema,
  playersSchema,
  statsRangeSchema,
  type StatsRangeDTO,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { Observable, map } from 'rxjs';

export type PlayersResponse = {
  players: IPlayerDTO[];
  page: number;
};

@Service({ autoProvided: false })
export class PlayersService {
  #httpService = inject(HttpService);

  findOne(id: string): Observable<IPlayerDTO> {
    return this.#httpService.get<unknown>(`players/${id}`).pipe(
      checkedResponse(playerSchema, 'GET players/:id'),
      map(player => player as IPlayerDTO),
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
      .pipe(checkedResponse(statsRangeSchema, 'GET stats/players'));
  }

  create(player: IPlayerDTO): Observable<IPlayerDTO[]> {
    return this.#httpService.post<
      { players: SetOptional<IPlayerDTO, 'id' | 'isCaptain'>[] },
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

  getCaptainsPlayers(): Observable<IPlayerDTO[]> {
    return this.#httpService.get<unknown>('players', { isCaptain: true }).pipe(
      checkedResponse(playersSchema, 'GET players?isCaptain=true'),
      map(players => players as IPlayerDTO[]),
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
