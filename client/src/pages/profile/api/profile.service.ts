import { inject, Service } from '@angular/core';
import { profileSchema } from '@sfl/schemas';
import type { Profile, ProfileInput } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** The own account of the signed-in person (S10.90). */
@Service()
export class ProfileService {
  private readonly http = inject(HttpService);

  get(): Observable<Profile> {
    return this.http.get<unknown>('me').pipe(
      checkedResponse(profileSchema, 'GET me'),
      map(profile => profile as Profile),
    );
  }

  /** The person leaves (S8.20): the account is anonymized, every session ends. */
  leave(): Observable<unknown> {
    return this.http.delete<unknown>('me');
  }

  update(input: ProfileInput): Observable<Profile> {
    return this.http.patch<ProfileInput, unknown>('me', input).pipe(
      checkedResponse(profileSchema, 'PATCH me'),
      map(profile => profile as Profile),
    );
  }
}
