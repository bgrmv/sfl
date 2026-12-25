import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { PERMISSION_AREAS, PERMISSION_ROLES, PERMISSIONS } from '@sfl/schemas';
import type { Permission, PermissionKey, PermissionRole } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { PermissionsAdminService } from '../api/permissions-admin.service';
import { roleLabel } from '../model/account-rights';
import { AdminFeatureFlagsComponent } from './admin-feature-flags';

/**
 * Roles and permissions (S8.28, ADR 0030): from which role each action is open.
 * A higher role has everything a lower one has, so an action has one threshold,
 * not a checkbox per role. A choice is saved at once; the row waits for the
 * server, and the log keeps who changed what. The actions of the admin are fixed.
 * The actions come in cards by area (S10.105). Under them who sees which feature (S8.29).
 */
@Component({
  selector: 'sfl-admin-permissions-page',
  imports: [...KIT, AdminFeatureFlagsComponent],
  providers: [PermissionsAdminService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* One grid for every card: the columns of the areas stand under each other */
    .perm-table {
      table-layout: fixed;
      width: 100%;
    }
    .perm-col-min {
      width: 11rem;
    }
    .perm-col-default {
      width: 10rem;
    }
    .perm-min {
      white-space: nowrap;
    }
    .perm-default {
      white-space: nowrap;
    }
    /* As wide as the longest role, so the name is never cut */
    .perm-select {
      width: 100%;
      min-width: max-content;
    }
    .perm-areas {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PERMISSIONS'"
    >
      <sfl-page-head
        title="Roles and permissions"
        lead="From which role each action is open. A higher role has everything a lower one has. A change works from the next request of the person."
      />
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
        <div class="perm-areas">
          @for (a of areas(); track a.area) {
            <sfl-card [title]="a.area">
              <table class="k-table perm-table">
                <caption class="k-visually-hidden">
                  {{ a.area }}: the lowest role each action is open to
                </caption>
                <colgroup>
                  <col />
                  <col class="perm-col-min" />
                  <col class="perm-col-default" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Open from</th>
                    <th>Default</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of a.rows; track p.key) {
                    <tr>
                      <td>
                        {{ p.label }}
                        @if (p.fixed) {
                          <div class="k-muted k-small">
                            Stays with the admin: nobody locks the admin out.
                          </div>
                        }
                      </td>
                      <td class="perm-min">
                        <select
                          class="k-select perm-select"
                          [attr.aria-label]="'Open from, ' + p.label"
                          [disabled]="p.fixed || saving() === p.key"
                          (change)="set(p, $any($event.target))"
                        >
                          @for (r of roles; track r) {
                            <option
                              [value]="r"
                              [selected]="r === p.min"
                            >
                              {{ label(r) }}
                            </option>
                          }
                        </select>
                      </td>
                      <td class="perm-default k-small k-muted">
                        {{ label(p.default) }}
                        @if (p.min !== p.default) {
                          <sfl-badge tone="outline">changed</sfl-badge>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </sfl-card>
          }
        </div>
      }
      <sfl-admin-feature-flags />
    </div>
  `,
})
export class AdminPermissionsPageComponent {
  private readonly permissions = inject(PermissionsAdminService);

  protected readonly roles = PERMISSION_ROLES;
  protected readonly label = roleLabel;
  protected readonly rows = signal<Permission[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal('');
  protected readonly error = signal('');
  /** The areas in their order, each with its actions; an unknown action goes to System. */
  protected readonly areas = computed(() =>
    PERMISSION_AREAS.map(area => ({
      area,
      rows: this.rows().filter(
        p => (PERMISSIONS[p.key as PermissionKey]?.area ?? 'System') === area,
      ),
    })).filter(a => a.rows.length),
  );

  constructor() {
    this.permissions
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.rows.set(result.value);
      });
  }

  /** Saved at once; on a refusal the choice goes back and the reason is said. */
  protected set(row: Permission, select: HTMLSelectElement) {
    const min = select.value as PermissionRole;
    this.saving.set(row.key);
    this.error.set('');
    this.permissions
      .set(row.key, min)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) {
          select.value = row.min;
          return this.error.set(apiErrorMessage(result.error));
        }
        this.rows.update(list =>
          list.map(p => (p.key === row.key ? result.value : p)),
        );
      });
  }
}
