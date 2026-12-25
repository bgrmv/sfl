import { inject, Service } from '@angular/core';
import {
  accessRequestsSchema,
  adminUserSchema,
  adminUsersSchema,
  profileSchema,
} from '@sfl/schemas';
import type {
  AccountStateInput,
  AccessRequest,
  AdminUser,
  AdminUserUpdateInput,
  AssignableRole,
  Profile,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** Accounts and their access levels (the staff, ADR 0030). */
@Service()
export class UsersAdminService {
  private readonly http = inject(HttpService);

  list(): Observable<AdminUser[]> {
    return this.http.get<unknown>('users').pipe(
      checkedResponse(adminUsersSchema, 'GET users'),
      map(users => users as AdminUser[]),
    );
  }

  /** Requests for access from the sign-in page (S8.26). */
  requests(): Observable<AccessRequest[]> {
    return this.http.get<unknown>('access-requests').pipe(
      checkedResponse(accessRequestsSchema, 'GET access-requests'),
      map(rows => rows as AccessRequest[]),
    );
  }

  /** The account is made with the role, as by an invite. */
  approveRequest(id: string, role: AssignableRole): Observable<AdminUser> {
    return this.http
      .post<{ role: AssignableRole }, unknown>(
        `access-requests/${id}/approve`,
        { role },
      )
      .pipe(
        checkedResponse(adminUserSchema, 'POST access-requests/:id/approve'),
        map(user => user as AdminUser),
      );
  }

  rejectRequest(id: string): Observable<unknown> {
    return this.http.post<object, unknown>(`access-requests/${id}/reject`, {});
  }

  /** The card of an account: the own fields, Google, the linked player (S10.93). */
  card(id: string): Observable<Profile> {
    return this.http.get<unknown>(`users/${id}`).pipe(
      checkedResponse(profileSchema, 'GET users/:id'),
      map(profile => profile as Profile),
    );
  }

  update(id: string, input: AdminUserUpdateInput): Observable<Profile> {
    return this.http
      .patch<AdminUserUpdateInput, unknown>(`users/${id}`, input)
      .pipe(
        checkedResponse(profileSchema, 'PATCH users/:id'),
        map(profile => profile as Profile),
      );
  }

  /** The next sign-in with Google under the email of the person links a new account (S8.19). */
  detachGoogle(id: string): Observable<unknown> {
    return this.http.delete<unknown>(`users/${id}/google`);
  }

  /** The person is signed out and cannot sign in until unblocked (S8.21). */
  block(id: string, reason: string): Observable<AdminUser> {
    return this.http
      .post<{ reason: string }, unknown>(`users/${id}/block`, { reason })
      .pipe(
        checkedResponse(adminUserSchema, 'POST users/:id/block'),
        map(user => user as AdminUser),
      );
  }

  unblock(id: string): Observable<AdminUser> {
    return this.http.post<object, unknown>(`users/${id}/unblock`, {}).pipe(
      checkedResponse(adminUserSchema, 'POST users/:id/unblock'),
      map(user => user as AdminUser),
    );
  }

  /** Instead of deletion (S8.32): in the archive, passed away, or active again. */
  setState(
    id: string,
    state: AccountStateInput['state'],
  ): Observable<AdminUser> {
    return this.http.put<unknown>(`users/${id}/state`, { state }).pipe(
      checkedResponse(adminUserSchema, 'PUT users/:id/state'),
      map(user => user as AdminUser),
    );
  }

  /** One role per person (ADR 0030); `null` leaves the level of a guest. Saved at once. */
  setRole(id: string, role: AssignableRole | null): Observable<AdminUser> {
    return this.http
      .patch<{ role: AssignableRole | null }, unknown>(`users/${id}/roles`, {
        role,
      })
      .pipe(
        checkedResponse(adminUserSchema, 'PATCH users/:id/roles'),
        map(user => user as AdminUser),
      );
  }
}
