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
import { TableQuery } from '@shared/lib/table-query';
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
  styles: `
    .users-toolbar {
      margin-bottom: 4px;
    }
    .users-search {
      width: min(320px, 100%);
    }
    .users-table td {
      vertical-align: middle;
    }
    .users-role {
      width: 1%;
      text-align: center;
    }
    .users-name {
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
      text-align: left;
    }
    .users-name:hover {
      text-decoration: underline;
    }
    .users-access {
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: nowrap;
    }
    .users-actions {
      width: 1%;
      white-space: nowrap;
      text-align: right;
    }
    .users-name:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_USERS'"
    >
      <sfl-page-head
        title="Users and access"
        lead="Only an admin gives roles and blocks accounts. Nobody takes the admin role from themselves or blocks themselves."
      />
      <sfl-card
        flag="FF_ADMIN_USERS"
        title="Levels"
      >
        <ul class="k-small">
          <li>
            <b>Admin:</b>
            everything, including roles, players, teams and statistics.
          </li>
          <li>
            <b>Moderator:</b>
            confirms games and reviews comments.
          </li>
          <li>
            <b>User:</b>
            a signed-in person: reads the public part and the own profile.
          </li>
          <li>
            <b>No role:</b>
            the level of a guest, reads only what is public.
          </li>
        </ul>
      </sfl-card>
      @if (requests().length) {
        <sfl-card
          *sflFeature="'FF_SIGN_IN_REQUEST'"
          flag="FF_SIGN_IN_REQUEST"
          [title]="'Requests for access · ' + requests().length"
        >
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
        </sfl-card>
      }
      <sfl-card
        flag="FF_ADMIN_USERS"
        [title]="'Accounts · ' + shown().length"
      >
        <div class="k-row k-between users-toolbar">
          <div class="k-row">
            <label
              class="k-visually-hidden"
              for="q"
            >
              Search by name or nickname
            </label>
            <input
              id="q"
              class="k-input users-search"
              type="search"
              placeholder="Search by name or nickname"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
            />
            <label class="k-check">
              <input
                id="blocked-only"
                type="checkbox"
                [checked]="blockedOnly()"
                (change)="blockedOnly.set($any($event.target).checked)"
              />
              Blocked only
            </label>
          </div>
          <button
            sflBtn
            type="button"
            title="By the Google address: a player is not needed"
            (click)="invite()"
          >
            Invite a person
          </button>
        </div>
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
          <table class="k-table users-table">
            <caption class="k-visually-hidden">
              Accounts and their roles
            </caption>
            <thead>
              <tr>
                <th
                  sflSortKey="person"
                  [query]="tq"
                >
                  Person
                </th>
                @for (r of roles; track r) {
                  <th
                    class="users-role"
                    [sflSortKey]="r"
                    [query]="tq"
                  >
                    {{ label(r) }}
                  </th>
                }
                <th
                  sflSortKey="google"
                  [query]="tq"
                >
                  Google
                </th>
                <th
                  sflSortKey="access"
                  [query]="tq"
                >
                  Access
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (u of shown(); track u.id) {
                <tr>
                  <td>
                    <button
                      class="k-link users-name"
                      type="button"
                      [attr.aria-label]="'Open the account of ' + u.name"
                      [disabled]="saving() === u.id"
                      (click)="openCard(u)"
                    >
                      {{ u.nickname || u.name || '—' }}
                    </button>
                    <div class="k-muted k-small">
                      {{ u.name }} {{ u.surname }}
                    </div>
                  </td>
                  @for (r of roles; track r) {
                    <td class="users-role">
                      <input
                        class="k-box"
                        type="checkbox"
                        [checked]="has(u, r)"
                        [attr.aria-label]="label(r) + ' for ' + u.name"
                        [disabled]="saving() === u.id"
                        (change)="toggle(u, r, $any($event.target))"
                      />
                    </td>
                  }
                  <td>
                    @if (u.hasGoogle) {
                      <sfl-badge tone="accent">Linked</sfl-badge>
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
                      <span class="k-muted">—</span>
                    }
                  </td>
                  <td>
                    @if (u.blocked) {
                      <div class="users-access">
                        <sfl-badge
                          tone="neg"
                          [title]="'Reason: ' + u.blocked.reason"
                          [attr.aria-label]="'Blocked: ' + u.blocked.reason"
                        >
                          Blocked
                        </sfl-badge>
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
                      </div>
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
                  <td class="users-actions">
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [attr.aria-label]="'Edit the account of ' + u.name"
                      [disabled]="saving() === u.id"
                      (click)="openCard(u)"
                    >
                      Edit
                    </button>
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
  /** Sorting by a click on a header; without one: admins first, then by name. */
  protected readonly tq = new TableQuery([
    { key: 'person', label: 'Person', type: 'text' },
    { key: 'ADMIN', label: 'Admin', type: 'number' },
    { key: 'MODERATOR', label: 'Moderator', type: 'number' },
    { key: 'USER', label: 'User', type: 'number' },
    { key: 'google', label: 'Google (linked/none)', type: 'text' },
    { key: 'access', label: 'Access (active/blocked)', type: 'text' },
  ]);

  protected readonly shown = computed(() => this.tq.apply(this.natural()));

  private readonly natural = computed(() => {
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
      )
      .map(u => ({
        ...u,
        person: u.nickname || u.name,
        ADMIN: Number(u.roles.includes('ADMIN')),
        MODERATOR: Number(u.roles.includes('MODERATOR')),
        USER: Number(u.roles.includes('USER')),
        google: u.hasGoogle ? 'linked' : 'none',
        access: u.blocked ? 'blocked' : 'active',
      }));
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
        width: '480px',
        maxWidth: '95vw',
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
            width: '480px',
            maxWidth: '95vw',
            data: {
              mode: 'card',
              profile: result.value,
              blocked: user.blocked,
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

  protected has(user: AdminUser, role: AssignableRole): boolean {
    return user.roles.includes(role);
  }

  /**
   * A click on a role is saved at once (no Save button): the row waits for
   * the server; on a refusal the box goes back and the reason is shown.
   */
  protected toggle(
    user: AdminUser,
    role: AssignableRole,
    box: HTMLInputElement,
  ) {
    const on = box.checked;
    const next = (
      user.roles.filter(r =>
        (ASSIGNABLE_ROLES as readonly string[]).includes(r),
      ) as AssignableRole[]
    ).filter(r => r !== role);
    if (on) next.push(role);

    this.saving.set(user.id);
    this.error.set('');
    this.users
      .setRoles(user.id, next)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) {
          box.checked = !on;
          return this.error.set(apiErrorMessage(result.error));
        }
        this.all.update(list =>
          list.map(u => (u.id === user.id ? result.value : u)),
        );
      });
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
}

/** Admins first, then moderators, then the rest. */
function rank(user: AdminUser): number {
  return rankOf(user.roles);
}
