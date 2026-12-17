import { inject, Service } from '@angular/core';
import { registrationStatusSchema } from '@sfl/schemas';
import type { RegistrationInput, RegistrationStatus } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** Open registration through Google (S8.20): the registration itself is in an HttpOnly cookie. */
@Service()
export class RegistrationService {
  private readonly http = inject(HttpService);

  /** Is registration open, and the registration of this browser, if one waits. */
  status(): Observable<RegistrationStatus> {
    return this.http.get<unknown>('auth/registration').pipe(
      checkedResponse(registrationStatusSchema, 'GET auth/registration'),
      map(status => status as RegistrationStatus),
    );
  }

  /** Makes the account; the session comes in the refresh cookie. */
  register(input: RegistrationInput): Observable<unknown> {
    return this.http.post<RegistrationInput, unknown>(
      'auth/registration',
      input,
    );
  }
}
