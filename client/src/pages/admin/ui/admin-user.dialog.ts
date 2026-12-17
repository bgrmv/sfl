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
import { adminUserUpdateInputSchema } from '@sfl/schemas';
import type { AdminUser, AdminUserUpdateInput, Profile } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import type { Observable } from 'rxjs';

/**
 * The card of an account (S10.93): the own fields and the address. Roles are
 * given by the checkboxes of the list, not here (S10.94). The page sends the
 * request through `send`: on an error the dialog stays open with the answer
 * of the server; on success it closes with it.
 */
export interface AdminUserDialogData {
  profile: Profile;
  /** When and why the account is blocked (S8.21), from the row of the list. */
  blocked?: AdminUser['blocked'];
  /** The account of the signed-in admin: the own address is not changed here (ADR 0030). */
  self?: boolean;
  send: (input: AdminUserUpdateInput) => Observable<unknown>;
}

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
    <h2 mat-dialog-title>Account of {{ profile.nickname || profile.name }}</h2>
    <mat-dialog-content>
      <form
        id="admin-user-form"
        class="k-col"
        (submit)="$event.preventDefault(); save()"
      >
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
        <div class="k-field">
          <label for="user-nickname">Nickname</label>
          <input
            id="user-nickname"
            class="k-input"
            [value]="nickname()"
            (input)="nickname.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="user-email">Google address</label>
          <input
            id="user-email"
            class="k-input"
            type="email"
            autocomplete="off"
            [disabled]="self"
            [value]="email()"
            (input)="email.set($any($event.target).value)"
          />
          <span class="k-hint">
            @if (self) {
              Your own address is changed by another admin.
            } @else {
              Empty takes the address away. A linked Google account stays
              linked.
            }
          </span>
        </div>
      </form>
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
        <dt>Role</dt>
        <dd class="k-row">
          <sfl-role-badge [roles]="profile.roles" />
          @if (!profile.roles.length) {
            <span class="k-muted">No role</span>
          }
        </dd>
      </dl>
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
        Save
      </button>
    </mat-dialog-actions>
  `,
})
export class AdminUserDialogComponent {
  private readonly ref = inject(MatDialogRef<AdminUserDialogComponent>);
  private readonly data: AdminUserDialogData = inject(MAT_DIALOG_DATA);

  protected readonly profile = this.data.profile;
  protected readonly blocked = this.data.blocked ?? null;
  protected readonly self = this.data.self ?? false;

  protected readonly name = signal(this.profile.name ?? '');
  protected readonly surname = signal(this.profile.surname ?? '');
  protected readonly nickname = signal(this.profile.nickname ?? '');
  protected readonly email = signal(this.profile.email ?? '');
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  private readonly input = computed(() =>
    adminUserUpdateInputSchema.safeParse({
      name: this.name(),
      surname: this.surname(),
      nickname: this.nickname().trim() || null,
      email: this.email().trim() || null,
    }),
  );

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
    this.data
      .send(parsed.data as AdminUserUpdateInput)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.ref.close(result.value);
      });
  }
}
