import { rankOf } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { ASSIGNABLE_ROLES } from '@sfl/schemas';
import type { AccessRequest, AdminUser, AssignableRole } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { FeatureService, KIT } from '@shared/ui/kit';
import { UsersAdminService } from '../api/users-admin.service';
import { hiddenNames } from '../model/hidden-names';
import { roleLabel, STATE_LABEL } from '../model/account-rights';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

const FILTERS = [
  'All',
  'Staff',
  'Blocked',
  'Closed',
  'No Google',
  'Hidden names',
] as const;
type Filter = (typeof FILTERS)[number];

/**
 * Users and access (S10.96): who is who, the level and the state of each account.
 * A row opens the profile, where the role, the address and the access are changed;
 * the list itself changes nothing. Requests for access are the second tab.
 */
@Component({
  selector: 'sfl-admin-users-page',
  imports: [DateTextPipe, RouterLink, ...KIT],
  providers: [UsersAdminService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .users-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .users-search {
      width: min(320px, 100%);
    }
    .users-table td {
      vertical-align: middle;
    }
    .users-person {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .users-person a {
      font-weight: 600;
    }
    .users-email {
      overflow-wrap: anywhere;
    }
    .users-state {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_USERS'"
    >
      <sfl-page-head
        title="Users and access"
        lead="Open a person to change the role, the address or the access. You change only people below your own level."
      />
      @if (showRequests()) {
        <sfl-segmented
          label="View"
          [options]="tabs()"
          [value]="tab() === 'requests' ? tabs()[1] : tabs()[0]"
          (changed)="tab.set($event === tabs()[0] ? 'accounts' : 'requests')"
        />
      }
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (tab() === 'requests' && showRequests()) {
        <sfl-card [title]="'Requests for access · ' + requests().length">
          @if (!requests().length) {
            <sfl-state
              kind="empty"
              text="Nobody is waiting."
            />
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
                      <sfl-person-name
                        [name]="r.name"
                        [nickname]="r.nickname ?? ''"
                        [surname]="r.surname"
                      />
                    </td>
                    <td class="users-email">{{ r.email }}</td>
                    <td class="k-small">
                      {{ r.createdAt | sflDate }}
                    </td>
                    <td>
                      <select
                        class="k-select"
                        [attr.aria-label]="'Role for ' + r.name"
                        (change)="chooseRole(r, $any($event.target).value)"
                      >
                        @for (role of requestRoleOptions(); track role) {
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
      } @else {
        <sfl-card [title]="'Accounts · ' + shown().length">
          <div class="users-toolbar">
            <label
              class="k-visually-hidden"
              for="q"
            >
              Search by name or address
            </label>
            <input
              id="q"
              class="k-input users-search"
              type="search"
              placeholder="Search by name or address"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
            />
            <sfl-segmented
              label="Show"
              [options]="filters"
              [value]="filter()"
              (changed)="filter.set($any($event))"
            />
          </div>
          @if (loading()) {
            <sfl-state kind="loading" />
          } @else if (!shown().length) {
            <sfl-state
              kind="empty"
              text="Nobody matches."
            />
          } @else {
            <table class="k-table users-table">
              <caption class="k-visually-hidden">
                Accounts, their roles and their state
              </caption>
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Google address</th>
                  <th>Role</th>
                  <th>State</th>
                  <th>Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                @for (u of shown(); track u.id) {
                  <tr>
                    <td>
                      <div class="users-person">
                        <sfl-avatar
                          [text]="initials(u)"
                          [src]="u.picture"
                          [size]="32"
                          [deceased]="u.state === 'deceased'"
                        />
                        <div>
                          <a [routerLink]="['/admin/users', u.id] | sflPage">
                            <sfl-person-name
                              [name]="u.name ?? ''"
                              [nickname]="u.nickname ?? ''"
                              [surname]="u.surname ?? ''"
                              [text]="fullName(u)"
                            />
                          </a>
                          &ngsp;
                          @if (u.id === me()?.id) {
                            <span class="k-muted k-small">· you</span>
                          }
                        </div>
                      </div>
                    </td>
                    <td class="users-email k-small">
                      {{ u.email || '—' }}
                    </td>
                    <td>
                      <sfl-role-badge [roles]="u.roles" />
                      @if (!rank(u)) {
                        <span class="k-muted k-small">No role</span>
                      }
                    </td>
                    <td>
                      <div class="users-state">
                        @if (stateLabel[u.state]; as words) {
                          <sfl-badge tone="muted">{{ words }}</sfl-badge>
                        }
                        @if (u.blocked) {
                          <sfl-badge
                            tone="neg"
                            [attr.aria-label]="'Blocked: ' + u.blocked.reason"
                          >
                            Blocked
                          </sfl-badge>
                        }
                        @if (hidden(u); as words) {
                          <sfl-badge
                            tone="muted"
                            title="The site does not show it to visitors"
                          >
                            {{ words }}
                          </sfl-badge>
                        }
                        @if (!u.lastSignInAt) {
                          <sfl-badge tone="muted">Not signed in yet</sfl-badge>
                        }
                      </div>
                    </td>
                    <td class="k-small">
                      {{ u.lastSignInAt ? (u.lastSignInAt | sflDate) : '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </sfl-card>
      }
    </div>
  `,
})
export class AdminUsersPageComponent {
  private readonly users = inject(UsersAdminService);
  private readonly dialog = inject(MatDialog);
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);
  protected readonly me = this.auth.user;

  protected readonly filters = FILTERS;
  protected readonly stateLabel = STATE_LABEL;
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly filter = signal<Filter>('All');
  protected readonly tab = signal<'accounts' | 'requests'>('accounts');
  protected readonly saving = signal('');

  private readonly all = signal<AdminUser[]>([]);
  protected readonly requests = signal<AccessRequest[]>([]);
  /** The role chosen for a request; USER until another is picked. */
  protected readonly requestRoles = signal<Record<string, AssignableRole>>({});

  /** Requests are answered by those the action is open to (S8.28). */
  protected readonly showRequests = computed(
    () =>
      this.auth.can('access-requests.answer') &&
      this.features.isOn('FF_PUBLIC_SIGN_IN_REQUEST'),
  );
  protected readonly tabs = computed(() => [
    'Accounts',
    `Requests (${this.requests().length})`,
  ]);
  /** A request gets a role below the own one; the admin gives any. */
  protected readonly requestRoleOptions = computed(() => {
    const own = rankOf(this.me()?.roles ?? []);
    return ASSIGNABLE_ROLES.filter(
      r => this.auth.isAdmin() || rankOf([r]) < own,
    );
  });

  /** Higher roles first, then by name. */
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase();
    const filter = this.filter();
    return this.all()
      .filter(u =>
        filter === 'Staff'
          ? rankOf(u.roles) >= rankOf(['MODERATOR'])
          : filter === 'Blocked'
            ? !!u.blocked
            : filter === 'Closed'
              ? u.state === 'archived' || u.state === 'deceased'
              : filter === 'No Google'
                ? !u.hasGoogle
                : filter === 'Hidden names'
                  ? !!hiddenNames(u)
                  : true,
      )
      .filter(
        u =>
          !q ||
          [u.name, u.surname, u.nickname ?? '', u.email ?? '']
            .join(' ')
            .toLowerCase()
            .includes(q),
      )
      .sort(
        (a, b) =>
          rankOf(b.roles) - rankOf(a.roles) ||
          this.fullName(a).localeCompare(this.fullName(b)),
      );
  });

  constructor() {
    this.users
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.all.set(result.value);
      });
    if (this.showRequests()) {
      this.users
        .requests()
        .pipe(toResult())
        .subscribe(result => {
          if (!result.ok) return this.error.set(apiErrorMessage(result.error));
          this.requests.set(result.value);
        });
    }
  }

  protected label = roleLabel;
  protected readonly hidden = hiddenNames;
  protected rank = (u: AdminUser) => rankOf(u.roles);

  protected fullName(u: AdminUser): string {
    return [u.name, u.surname].filter(Boolean).join(' ') || u.nickname || '—';
  }

  protected initials(u: AdminUser): string {
    return (
      [u.name, u.surname]
        .filter(Boolean)
        .map(part => part[0])
        .join('')
        .toUpperCase() || '?'
    );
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
}
