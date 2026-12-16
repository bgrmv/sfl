import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import {
  ASSIGNABLE_ROLES,
  adminUserUpdateInputSchema,
  userInviteInputSchema,
} from '@sfl/schemas';
import type {
  AdminUser,
  AdminUserUpdateInput,
  AssignableRole,
  Profile,
  UserInviteInput,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import type { Observable } from 'rxjs';

/**
 * Invite a person by the Google address, or open the card of an account
 * (S10.93). The page sends the request through `send`: on an error the dialog
 * stays open with the answer of the server; on success it closes with it.
 */
export type AdminUserDialogData =
  | {
      mode: 'invite';
      send: (input: UserInviteInput) => Observable<unknown>;
    }
  | {
      mode: 'card';
      profile: Profile;
      /** When and why the account is blocked (S8.21), from the row of the list. */
      blocked?: AdminUser['blocked'];
      send: (input: AdminUserUpdateInput) => Observable<unknown>;
    };

@Component({
  selector: 'sfl-admin-user-dialog',
  imports: [
    DatePipe,
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .user-dialog__facts {
      margin: 16px 0 0;
      padding-top: 16px;
      border-top: 1px solid var(--sfl-border);
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 10px 16px;
      align-items: baseline;
      font-size: var(--sfl-fs-sm);
    }
    .user-dialog__facts dt {
      color: var(--sfl-muted);
    }
    .user-dialog__facts dd {
      margin: 0;
    }
    .user-dialog__neg {
      color: var(--sfl-neg);
      font-weight: 600;
    }
  `,
  template: `
    <h2 mat-dialog-title>
      {{
        profile
          ? 'Account of ' + (profile.nickname || profile.name)
          : 'Invite a person'
      }}
    </h2>
    <mat-dialog-content>
      <form
        id="admin-user-form"
        class="k-col"
        (submit)="$event.preventDefault(); save()"
      >
        @if (!profile) {
          <p class="k-small k-muted">
            The person signs in with Google under this address. A player is not
            needed: link one later.
          </p>
        }
        <div class="k-field">
          <label for="user-name">Name</label>
          <input
            id="user-name"
            class="k-input"
            required
            [value]="name()"
            (input)="name.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="user-surname">Surname</label>
          <input
            id="user-surname"
            class="k-input"
            [value]="surname()"
            (input)="surname.set($any($event.target).value)"
          />
        </div>
        @if (profile) {
          <div class="k-field">
            <label for="user-nickname">Nickname</label>
            <input
              id="user-nickname"
              class="k-input"
              [value]="nickname()"
              (input)="nickname.set($any($event.target).value)"
            />
          </div>
        }
        <div class="k-field">
          <label for="user-email">Google address</label>
          <input
            id="user-email"
            class="k-input"
            type="email"
            autocomplete="off"
            [required]="!profile"
            [value]="email()"
            (input)="email.set($any($event.target).value)"
          />
          @if (profile) {
            <span class="k-hint">
              Empty takes the address away. A linked Google account stays
              linked.
            </span>
          }
        </div>
        @if (!profile) {
          <div class="k-field">
            <label for="user-role">Role</label>
            <select
              id="user-role"
              class="k-select"
              (change)="role.set($any($event.target).value)"
            >
              @for (r of roles; track r) {
                <option
                  [value]="r"
                  [selected]="r === role()"
                >
                  {{ label(r) }}
                </option>
              }
            </select>
          </div>
        }
      </form>
      @if (profile) {
        <dl class="user-dialog__facts">
          <dt>Google</dt>
          <dd>
            @for (i of profile.identities; track i.provider) {
              <div>{{ i.name || '—' }} · {{ i.email || '—' }}</div>
              <div class="k-muted k-small">
                @if (i.linkedAt) {
                  linked {{ i.linkedAt | date: 'd MMM y' }}
                }
                @if (i.lastSignInAt) {
                  · last sign-in {{ i.lastSignInAt | date: 'd MMM y' }}
                }
              </div>
            } @empty {
              <span class="k-muted">Has not signed in yet</span>
            }
          </dd>
          <dt>Player</dt>
          <dd>
            @if (profile.player; as pl) {
              <b>{{ pl.nickname }}</b>
              @if (pl.number !== null) {
                <span class="k-muted">· № {{ pl.number }}</span>
              }
            } @else {
              <span class="k-muted">Not linked</span>
            }
          </dd>
          @if (blocked; as b) {
            <dt>Blocked</dt>
            <dd>
              <span class="user-dialog__neg">{{ b.reason }}</span>
              <span class="k-muted k-small">
                · {{ b.at | date: 'd MMM y, HH:mm' }}
              </span>
            </dd>
          }
          <dt>Roles</dt>
          <dd class="k-row">
            @for (r of profile.roles; track r) {
              <sfl-badge>{{ r }}</sfl-badge>
            } @empty {
              <span class="k-muted">No role</span>
            }
          </dd>
        </dl>
      }
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        sflBtn
        variant="ghost"
        type="button"
        (click)="close()"
      >
        Cancel
      </button>
      <button
        sflBtn
        type="submit"
        form="admin-user-form"
        [disabled]="saving() || !name().trim()"
      >
        {{ profile ? 'Save' : 'Invite' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class AdminUserDialogComponent {
  private readonly ref = inject(MatDialogRef<AdminUserDialogComponent>);
  private readonly data: AdminUserDialogData = inject(MAT_DIALOG_DATA);

  protected readonly profile =
    this.data.mode === 'card' ? this.data.profile : null;
  protected readonly blocked =
    this.data.mode === 'card' ? (this.data.blocked ?? null) : null;
  protected readonly roles = ASSIGNABLE_ROLES;

  protected readonly name = signal(this.profile?.name ?? '');
  protected readonly surname = signal(this.profile?.surname ?? '');
  protected readonly nickname = signal(this.profile?.nickname ?? '');
  protected readonly email = signal(this.profile?.email ?? '');
  protected readonly role = signal<AssignableRole>('MODERATOR');
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  private readonly input = computed(() =>
    this.data.mode === 'card'
      ? adminUserUpdateInputSchema.safeParse({
          name: this.name(),
          surname: this.surname(),
          nickname: this.nickname().trim() || null,
          email: this.email().trim() || null,
        })
      : userInviteInputSchema.safeParse({
          name: this.name(),
          surname: this.surname(),
          email: this.email(),
          role: this.role(),
        }),
  );

  protected label(role: AssignableRole): string {
    return role.charAt(0) + role.slice(1).toLowerCase();
  }

  protected close() {
    this.ref.close();
  }

  protected save() {
    const parsed = this.input();
    if (!parsed.success) {
      return this.error.set(
        parsed.error.issues[0]?.message ?? 'Check the form',
      );
    }
    this.saving.set(true);
    this.error.set('');
    const request =
      this.data.mode === 'card'
        ? this.data.send(parsed.data as AdminUserUpdateInput)
        : this.data.send(parsed.data as UserInviteInput);
    request.pipe(toResult()).subscribe(result => {
      this.saving.set(false);
      if (!result.ok) return this.error.set(apiErrorMessage(result.error));
      this.ref.close(result.value);
    });
  }
}
