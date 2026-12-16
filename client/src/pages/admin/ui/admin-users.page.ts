import { rankOf } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ASSIGNABLE_ROLES } from '@sfl/schemas';
import type { AccessRequest, AdminUser, AssignableRole } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { MatDialog } from '@angular/material/dialog';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { FeatureService, KIT } from '@shared/ui/kit';
import { DatePipe } from '@angular/common';
import type { Observable } from 'rxjs';
import { UsersAdminService } from '../api/users-admin.service';
import {
  AdminUserDialogComponent,
  type AdminUserDialogData,
} from './admin-user.dialog';

/**
 * Access levels (admin only): who may do what. A person with no role has the
 * level of a guest. The server checks the rights again and keeps at least one
 * admin; a changed level ends the sessions of the person.
 */
@Component({
  selector: 'sfl-admin-users-page',
  imports: [DatePipe, ...KIT],
  providers: [UsersAdminService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_USERS'"
    >
      <sfl-page-head
        title="Users and access"
        lead="Only an admin gives roles and blocks accounts. Nobody can take the admin role from himself or block himself."
      />
      <sfl-card
        flag="FF_ADMIN_USERS"
        title="Levels"
      >
        <ul class="k-small">
          <li>
            <b>Admin</b>
            : everything, including roles, players, teams and statistics.
          </li>
          <li>
            <b>Moderator</b>
            : confirms games and reviews comments.
          </li>
          <li>
            <b>User</b>
            : a signed-in person: reads the public part and the own profile.
          </li>
          <li>
            <b>No role</b>
            : the level of a guest, reads only what is public.
          </li>
        </ul>
      </sfl-card>
      <sfl-card
        *sflFeature="'FF_SIGN_IN_REQUEST'"
        flag="FF_SIGN_IN_REQUEST"
        [title]="'Requests for access · ' + requests().length"
      >
        @if (!requests().length) {
          <p class="k-small k-muted">
            No requests. A person without access asks for it under "Continue
            with Google".
          </p>
        } @else {
          <table class="k-table">
            <caption class="k-visually-hidden">Requests for access</caption>
            <thead>
              <tr>
                <th>Person</th>
                <th>Google address</th>
                <th>Asked</th>
                <th>Role</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (r of requests(); track r.id) {
                <tr>
                  <td>
                    {{ r.name }} {{ r.surname }}
                    @if (r.nickname) {
                      <span class="k-muted k-small">{{ r.nickname }}</span>
                    }
                  </td>
                  <td>{{ r.email }}</td>
                  <td class="k-small">{{ r.createdAt | date: 'd MMM y' }}</td>
                  <td>
                    <select
                      class="k-select"
                      [attr.aria-label]="'Role for ' + r.name"
                      (change)="chooseRole(r, $any($event.target).value)"
                    >
                      @for (role of roles; track role) {
                        <option
                          [value]="role"
                          [selected]="role === roleFor(r)"
                        >
                          {{ label(role) }}
                        </option>
                      }
                    </select>
                  </td>
                  <td>
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      [disabled]="saving() === r.id"
                      (click)="approve(r)"
                    >
                      Let in
                    </button>
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [attr.aria-label]="'Turn down the request of ' + r.name"
                      [disabled]="saving() === r.id"
                      (click)="reject(r)"
                    >
                      Turn down
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </sfl-card>
      <sfl-card
        flag="FF_ADMIN_USERS"
        [title]="'Accounts · ' + shown().length"
      >
        <div class="k-row">
          <button
            sflBtn
            type="button"
            (click)="invite()"
          >
            Invite a person
          </button>
          <span class="k-small k-muted">
            By the Google address: a player is not needed.
          </span>
        </div>
        <div class="k-field">
          <label for="q">Search by name or nickname</label>
          <input
            id="q"
            class="k-input"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
        <label class="k-small">
          <input
            id="blocked-only"
            type="checkbox"
            [checked]="blockedOnly()"
            (change)="blockedOnly.set($any($event.target).checked)"
          />
          Blocked only
        </label>
        @if (error()) {
          <p
            class="k-callout"
            role="alert"
          >
            {{ error() }}
          </p>
        }
        @if (loading()) {
          <sfl-state kind="loading" />
        } @else {
          <table class="k-table">
            <caption class="k-visually-hidden">
              Accounts and their roles
            </caption>
            <thead>
              <tr>
                <th>Person</th>
                @for (r of roles; track r) {
                  <th>{{ label(r) }}</th>
                }
                <th>Google</th>
                <th>Access</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (u of shown(); track u.id) {
                <tr>
                  <td>
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [attr.aria-label]="'Open the account of ' + u.name"
                      [disabled]="saving() === u.id"
                      (click)="openCard(u)"
                    >
                      {{ u.nickname || u.name || '—' }}
                    </button>
                    <span class="k-muted k-small">
                      {{ u.name }} {{ u.surname }}
                    </span>
                  </td>
                  @for (r of roles; track r) {
                    <td>
                      <input
                        type="checkbox"
                        [checked]="has(u, r)"
                        [attr.aria-label]="label(r) + ' for ' + u.name"
                        [disabled]="saving() === u.id"
                        (change)="toggle(u, r, $any($event.target).checked)"
                      />
                    </td>
                  }
                  <td>
                    @if (u.hasGoogle) {
                      linked
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [attr.aria-label]="
                          'Reset the Google account of ' + u.name
                        "
                        [disabled]="saving() === u.id"
                        (click)="detachGoogle(u)"
                      >
                        Reset
                      </button>
                    } @else {
                      —
                    }
                  </td>
                  <td>
                    @if (u.blocked) {
                      <b>Blocked</b>
                      <span class="k-muted k-small">
                        {{ u.blocked.reason }}
                      </span>
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [attr.aria-label]="'Unblock ' + u.name"
                        [disabled]="saving() === u.id"
                        (click)="unblock(u)"
                      >
                        Unblock
                      </button>
                    } @else if (u.id !== me()?.id) {
                      <button
                        sflBtn
                        size="sm"
                        variant="ghost"
                        type="button"
                        [attr.aria-label]="'Block ' + u.name"
                        [disabled]="saving() === u.id"
                        (click)="block(u)"
                      >
                        Block
                      </button>
                    }
                  </td>
                  <td>
                    @if (dirty(u)) {
                      <button
                        sflBtn
                        size="sm"
                        type="button"
                        [disabled]="saving() === u.id"
                        (click)="save(u)"
                      >
                        Save
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </sfl-card>
    </div>
  `,
})
export class AdminUsersPageComponent {
  private readonly users = inject(UsersAdminService);
  private readonly dialog = inject(MatDialog);
  private readonly features = inject(FeatureService);
  protected readonly me = inject(AuthService).user;

  protected readonly roles = ASSIGNABLE_ROLES;
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly saving = signal('');
  protected readonly blockedOnly = signal(false);

  private readonly all = signal<AdminUser[]>([]);
  protected readonly requests = signal<AccessRequest[]>([]);
  /** The role chosen for a request; USER until the admin picks another. */
  protected readonly requestRoles = signal<Record<string, AssignableRole>>({});
  /** Roles chosen but not saved yet, by user id. */
  private readonly drafts = signal<Record<string, AssignableRole[]>>({});

  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.all()
      .filter(u => !this.blockedOnly() || u.blocked)
      .filter(u =>
        !q
          ? true
          : [u.name, u.surname, u.nickname ?? '']
              .join(' ')
              .toLowerCase()
              .includes(q),
      )
      .sort(
        (a, b) =>
          rank(b) - rank(a) ||
          (a.nickname ?? a.name).localeCompare(b.nickname ?? b.name),
      );
  });

  constructor() {
    this.load();
    if (this.features.isOn('FF_SIGN_IN_REQUEST')) {
      this.users
        .requests()
        .pipe(toResult())
        .subscribe(result => {
          if (!result.ok) return this.error.set(apiErrorMessage(result.error));
          this.requests.set(result.value);
        });
    }
  }

  protected chooseRole(request: AccessRequest, role: AssignableRole) {
    this.requestRoles.update(roles => ({ ...roles, [request.id]: role }));
  }

  protected roleFor(request: AccessRequest): AssignableRole {
    return this.requestRoles()[request.id] ?? 'USER';
  }

  /** The account is made with the chosen role; the request leaves the queue (S8.26). */
  protected approve(request: AccessRequest) {
    this.saving.set(request.id);
    this.error.set('');
    this.users
      .approveRequest(request.id, this.roleFor(request))
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.requests.update(list => list.filter(r => r.id !== request.id));
        this.all.update(list => [...list, result.value]);
      });
  }

  protected reject(request: AccessRequest) {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Turn down the request of ${request.name} ${request.surname}?`,
          text: 'The request and the address are removed. The person can ask again.',
          confirmLabel: 'Turn down',
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.saving.set(request.id);
        this.error.set('');
        this.users
          .rejectRequest(request.id)
          .pipe(toResult())
          .subscribe(result => {
            this.saving.set('');
            if (!result.ok)
              return this.error.set(apiErrorMessage(result.error));
            this.requests.update(list => list.filter(r => r.id !== request.id));
          });
      });
  }

  private load() {
    this.users
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.all.set(result.value);
      });
  }

  /** An account by the Google address, without a player (S10.93). */
  protected invite() {
    this.dialog
      .open(AdminUserDialogComponent, {
        data: {
          mode: 'invite',
          send: input => this.users.invite(input),
        } satisfies AdminUserDialogData,
      })
      .afterClosed()
      .subscribe((user?: AdminUser) => {
        if (user) this.all.update(list => [...list, user]);
      });
  }

  /** The card of the account: the own fields and the address are edited there (S10.93). */
  protected openCard(user: AdminUser) {
    this.saving.set(user.id);
    this.error.set('');
    this.users
      .card(user.id)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.dialog
          .open(AdminUserDialogComponent, {
            data: {
              mode: 'card',
              profile: result.value,
              send: input => this.users.update(user.id, input),
            } satisfies AdminUserDialogData,
          })
          .afterClosed()
          .subscribe(saved => {
            if (saved) this.load();
          });
      });
  }

  protected label(role: AssignableRole): string {
    return role.charAt(0) + role.slice(1).toLowerCase();
  }

  private current(user: AdminUser): AssignableRole[] {
    return (
      this.drafts()[user.id] ??
      (user.roles.filter(r =>
        (ASSIGNABLE_ROLES as readonly string[]).includes(r),
      ) as AssignableRole[])
    );
  }

  protected has(user: AdminUser, role: AssignableRole): boolean {
    return this.current(user).includes(role);
  }

  protected dirty(user: AdminUser): boolean {
    return user.id in this.drafts();
  }

  protected toggle(user: AdminUser, role: AssignableRole, on: boolean) {
    const next = this.current(user).filter(r => r !== role);
    if (on) next.push(role);
    this.drafts.update(d => ({ ...d, [user.id]: next }));
  }

  /**
   * A wrong email or a lost Google account (S8.19): the account is forgotten,
   * the sessions end, the next sign-in under the email links a new one.
   */
  protected detachGoogle(user: AdminUser) {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Reset the Google account of ${user.nickname || user.name}?`,
          text: 'The person is signed out. The next sign-in with Google under the email set on the player links the account again.',
          confirmLabel: 'Reset',
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.saving.set(user.id);
        this.error.set('');
        this.users
          .detachGoogle(user.id)
          .pipe(toResult())
          .subscribe(result => {
            this.saving.set('');
            if (!result.ok)
              return this.error.set(apiErrorMessage(result.error));
            this.all.update(list =>
              list.map(u =>
                u.id === user.id ? { ...u, hasGoogle: false } : u,
              ),
            );
          });
      });
  }

  /** The person is signed out at once and cannot sign in (S8.21); the reason is kept for admins. */
  protected block(user: AdminUser) {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Block ${user.nickname || user.name}?`,
          text: 'The person is signed out at once and cannot sign in or change anything until unblocked.',
          confirmLabel: 'Block',
          reason: { label: 'Reason (seen by admins)' },
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((reason: string | false | undefined) => {
        if (typeof reason !== 'string' || !reason) return;
        this.apply(user, this.users.block(user.id, reason));
      });
  }

  protected unblock(user: AdminUser) {
    this.apply(user, this.users.unblock(user.id));
  }

  /** Sends a change of one account and shows the row the server answered with. */
  private apply(user: AdminUser, request: Observable<AdminUser>) {
    this.saving.set(user.id);
    this.error.set('');
    request.pipe(toResult()).subscribe(result => {
      this.saving.set('');
      if (!result.ok) return this.error.set(apiErrorMessage(result.error));
      this.all.update(list =>
        list.map(u => (u.id === user.id ? result.value : u)),
      );
    });
  }

  protected save(user: AdminUser) {
    this.saving.set(user.id);
    this.error.set('');
    this.users
      .setRoles(user.id, this.current(user))
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.all.update(list =>
          list.map(u => (u.id === user.id ? result.value : u)),
        );
        this.drafts.update(d => {
          const rest = { ...d };
          delete rest[user.id];
          return rest;
        });
      });
  }
}

/** Admins first, then moderators, then the rest. */
function rank(user: AdminUser): number {
  return rankOf(user.roles);
}
