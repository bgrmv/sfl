import { inject, Service } from '@angular/core';
import type { VisitRange, VisitsReport } from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import { Observable } from 'rxjs';

/** Which sections of the site are opened and for how long (S9.4). */
@Service()
export class VisitsService {
  private readonly http = inject(HttpService);

  report(range: VisitRange): Observable<VisitsReport> {
    return this.http.get<VisitsReport>('visits', { range });
  }
}
