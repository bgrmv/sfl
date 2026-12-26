import { inject, Service } from '@angular/core';
import { HttpService } from '@shared/api/http.service';
import { Observable } from 'rxjs';

export type TTopTotalPoints = {
  id: string;
  displayName: string;
  totalPoints: number;
};

export type TTopAncientRatingSystem = {
  id: string;
  displayName: string;
  ancientRatingSystem: {
    plusMinus: number;
    lastResult: number;
    totalPoints: number;
  };
};

@Service({ autoProvided: false })
export class ChartsService {
  private readonly httpService = inject(HttpService);

  public getTopTotalPointsPlayers(filter: {
    season: number;
    limit?: number;
  }): Observable<TTopTotalPoints[]> {
    return this.httpService.get<TTopTotalPoints[]>('charts/top-players', {
      system: 'total-points',
      ...filter,
    });
  }

  public getTopAncientRatingSystemPlayers(filter: {
    season: number;
    limit?: number;
  }): Observable<TTopAncientRatingSystem[]> {
    return this.httpService.get<TTopAncientRatingSystem[]>(
      'charts/top-players',
      { system: 'ancient', ...filter },
    );
  }
}
