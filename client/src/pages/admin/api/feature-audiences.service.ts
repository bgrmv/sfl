import { inject, Service } from '@angular/core';
import { featureAudienceSchema, featureAudiencesSchema } from '@sfl/schemas';
import type { FeatureAudience, FeatureAudienceRow } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** Who sees which feature (S8.29): the flags the owner moved. */
@Service()
export class FeatureAudiencesService {
  private readonly http = inject(HttpService);

  list(): Observable<FeatureAudienceRow[]> {
    return this.http.get<unknown>('features/audiences').pipe(
      checkedResponse(featureAudiencesSchema, 'GET features/audiences'),
      map(rows => rows as FeatureAudienceRow[]),
    );
  }

  /** null gives the flag back to the release. */
  set(
    key: string,
    audience: FeatureAudience | null,
  ): Observable<FeatureAudienceRow> {
    return this.http
      .patch<{ audience: FeatureAudience | null }, unknown>(`features/${key}`, {
        audience,
      })
      .pipe(
        checkedResponse(featureAudienceSchema, 'PATCH features/:key'),
        map(row => row as FeatureAudienceRow),
      );
  }
}
