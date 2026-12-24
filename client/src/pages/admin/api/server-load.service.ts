import { inject, Service } from '@angular/core';
import type { ServerHistory, ServerRange, ServerStatus } from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import { Observable } from 'rxjs';

/** The load of the machine the site runs on (S9.3). */
@Service()
export class ServerLoadService {
  private readonly http = inject(HttpService);

  status(): Observable<ServerStatus> {
    return this.http.get<ServerStatus>('server/status');
  }

  history(range: ServerRange): Observable<ServerHistory> {
    return this.http.get<ServerHistory>('server/history', { range });
  }
}
