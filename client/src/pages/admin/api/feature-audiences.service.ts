import { inject, Service } from '@angular/core';
import { featureAudienceSchema, featureAudiencesSchema } from '@sfl/schemas';
import type { FeatureAudienceInput, FeatureAudienceRow } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** Every flag of the site: the switch and who sees the feature (S8.29, S10.171). */
@Service()
export class FeatureAudiencesService {
  private readonly http = inject(HttpService);

  list(): Observable<FeatureAudienceRow[]> {
    return this.http.get<unknown>('features/audiences').pipe(
      checkedResponse(featureAudiencesSchema, 'GET features/audiences'),
      map(rows => rows as FeatureAudienceRow[]),
    );
  }

  set(
    key: string,
    input: FeatureAudienceInput,
  ): Observable<FeatureAudienceRow> {
    return this.http
      .patch<FeatureAudienceInput, unknown>(`features/${key}`, input)
      .pipe(
        checkedResponse(featureAudienceSchema, 'PATCH features/:key'),
        map(row => row as FeatureAudienceRow),
      );
  }
}
