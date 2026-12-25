import { inject, Service } from '@angular/core';
import {
  seasonClosingOverviewSchema,
  seasonClosingSchema,
  type SeasonCloseReason,
  type SeasonCloseTaskKey,
  type SeasonClosing,
  type SeasonClosingOverview,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, type Observable } from 'rxjs';

/** The closing of a season (S10.140): the tasks, the results, the lock. */
@Service()
export class SeasonClosingService {
  private readonly http = inject(HttpService);

  overview(): Observable<SeasonClosingOverview> {
    return this.http.get<unknown>('seasons/closing').pipe(
      checkedResponse(seasonClosingOverviewSchema, 'GET seasons/closing'),
      map(answer => answer as SeasonClosingOverview),
    );
  }

  get(season: number): Observable<SeasonClosing> {
    return this.checked(this.http.get<unknown>(`seasons/${season}/closing`));
  }

  run(season: number, key: SeasonCloseTaskKey): Observable<SeasonClosing> {
    return this.checked(
      this.http.post<unknown>(`seasons/${season}/closing/tasks/${key}`),
    );
  }

  skip(
    season: number,
    key: SeasonCloseTaskKey,
    reason: string,
  ): Observable<SeasonClosing> {
    return this.checked(
      this.http.put<unknown>(`seasons/${season}/closing/tasks/${key}/skip`, {
        reason,
      }),
    );
  }

  unskip(season: number, key: SeasonCloseTaskKey): Observable<SeasonClosing> {
    return this.checked(
      this.http.delete<unknown>(`seasons/${season}/closing/tasks/${key}/skip`),
    );
  }

  close(season: number): Observable<SeasonClosing> {
    return this.checked(this.http.post<unknown>(`seasons/${season}/closing`));
  }

  reopen(season: number, reason: string): Observable<SeasonClosing> {
    return this.checked(
      this.http.post<SeasonCloseReason, unknown>(
        `seasons/${season}/closing/reopen`,
        { reason },
      ),
    );
  }

  private checked(answer: Observable<unknown>): Observable<SeasonClosing> {
    return answer.pipe(
      checkedResponse(seasonClosingSchema, 'seasons/:season/closing'),
      map(closing => closing as SeasonClosing),
    );
  }
}
