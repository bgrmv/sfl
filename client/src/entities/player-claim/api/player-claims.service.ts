import { inject, Service } from '@angular/core';
import {
  myPlayerClaimSchema,
  playerClaimDecisionSchema,
  playerClaimSchema,
  playerClaimsSchema,
} from '@sfl/schemas';
import type { PlayerClaim, PlayerClaimInput } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** "This is me" (S10.91): the own claim, and the queue of the staff. */
@Service()
export class PlayerClaimsService {
  private readonly http = inject(HttpService);

  /** The latest own claim, any status, or null. */
  mine(): Observable<PlayerClaim | null> {
    return this.http.get<unknown>('claims/mine').pipe(
      checkedResponse(myPlayerClaimSchema, 'GET claims/mine'),
      map(claim => claim as PlayerClaim | null),
    );
  }

  create(input: PlayerClaimInput): Observable<PlayerClaim> {
    return this.http.post<PlayerClaimInput, unknown>('claims', input).pipe(
      checkedResponse(playerClaimSchema, 'POST claims'),
      map(claim => claim as PlayerClaim),
    );
  }

  cancel(id: string): Observable<PlayerClaim> {
    return this.http.post<unknown>(`claims/${id}/cancel`).pipe(
      checkedResponse(playerClaimSchema, 'POST claims/:id/cancel'),
      map(claim => claim as PlayerClaim),
    );
  }

  /** Staff: the claims that wait, with the person and the player. */
  queue(): Observable<PlayerClaim[]> {
    return this.http.get<unknown>('claims').pipe(
      checkedResponse(playerClaimsSchema, 'GET claims'),
      map(list => list as PlayerClaim[]),
    );
  }

  approve(id: string): Observable<PlayerClaim & { userId?: string }> {
    return this.http.post<unknown>(`claims/${id}/approve`).pipe(
      checkedResponse(playerClaimDecisionSchema, 'POST claims/:id/approve'),
      map(claim => claim as PlayerClaim & { userId?: string }),
    );
  }

  reject(id: string, reason: string): Observable<PlayerClaim> {
    return this.http
      .post<{ reason: string }, unknown>(`claims/${id}/reject`, { reason })
      .pipe(
        checkedResponse(playerClaimSchema, 'POST claims/:id/reject'),
        map(claim => claim as PlayerClaim),
      );
  }

  /** Staff: the person becomes the user of the player without a claim; the user who stays. */
  link(userId: string, playerId: string): Observable<{ userId: string }> {
    return this.http.post<{ playerId: string }, { userId: string }>(
      `users/${userId}/player`,
      { playerId },
    );
  }
}
