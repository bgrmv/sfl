import { inject, Service } from '@angular/core';
import type { AccessRequestInput } from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import type { Observable } from 'rxjs';

/** A request for access from the sign-in page (S8.26): open to visitors. */
@Service()
export class AccessRequestService {
  private readonly http = inject(HttpService);

  send(input: AccessRequestInput): Observable<unknown> {
    return this.http.post<AccessRequestInput, unknown>(
      'access-requests',
      input,
    );
  }
}
