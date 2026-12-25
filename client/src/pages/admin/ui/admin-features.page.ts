import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { isInAudience, isLongActive } from '@sfl/domain';
import { FEATURE_AUDIENCES, FIXED_FEATURES } from '@sfl/schemas';
import type {
  FeatureAudience,
  FeatureAudienceInput,
  FeatureAudienceRow,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { FEATURE_FLAGS, type FeatureKey } from '@shared/config/feature-flags';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';
import { FeatureAudiencesService } from '../api/feature-audiences.service';
import { FEATURE_GROUPS, featureGroup } from '../model/feature-groups';
import { FEATURE_PLACES, partnersOf } from '../model/feature-places';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

const LABELS: Readonly<Record<FeatureAudience, string>> = {
  ADMIN: 'Admin only',
  EDITOR: 'Editor and higher',
  MODERATOR: 'Moderator and higher',
  USER: 'Everyone signed in',
  EVERYONE: 'Everyone',
};

/** What the list is narrowed to: by the switch, or by what one person sees. */
const FILTERS: Readonly<
  Record<string, { label: string; has: (f: FeatureAudienceRow) => boolean }>
> = {
  all: { label: 'All flags', has: () => true },
  on: { label: 'On', has: f => f.enabled },
  off: { label: 'Off', has: f => !f.enabled },
  guest: seenBy('a guest', []),
  user: seenBy('a signed-in person', ['USER']),
  moderator: seenBy('a moderator', ['MODERATOR']),
  editor: seenBy('an editor', ['EDITOR']),
  admin: seenBy('the admin', ['ADMIN']),
};
function seenBy(who: string, roles: readonly string[]) {
  return {
    label: `Seen by ${who}`,
    has: (f: FeatureAudienceRow) =>
      f.enabled && isInAudience(roles, f.audience),
  };
}

/**
 * Feature flags (S8.29, S10.171, ADR 0038): the switch of each feature, who sees it, since when,
 * what it is and where. A choice is saved at once in the database and works without a release.
 */
@Component({
  selector: 'sfl-admin-features-page',
  imports: [DateTextPipe, RouterLink, ...KIT],
  providers: [FeatureAudiencesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .flags {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    .flag-filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sfl-gap);
    }
    .flag-filters .k-input {
      flex: 1 1 16rem;
    }
    .flag-filters .k-select {
      flex: 0 1 15rem;
    }
    .flag-table {
      table-layout: fixed;
      width: 100%;
    }
    .flag-col-on {
      width: 11rem;
    }
    .flag-col-audience {
      width: 14rem;
    }
    .flag-table td {
      vertical-align: top;
    }
    .flag-name {
      overflow-wrap: anywhere;
    }
    .flag-link[href] {
      color: var(--sfl-link);
      text-decoration: underline;
    }
    .flag-select {
      width: 100%;
    }
    .flag-table sfl-badge {
      margin-left: 0.5rem;
    }
    .flag-on {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    /* A phone: the switch and the choice stand under the name, so nothing is cut */
    @media (max-width: 600px) {
      .flag-table thead,
      .flag-table colgroup {
        display: none;
      }
      .flag-table tr,
      .flag-table td {
        display: block;
      }
      .flag-table tr:not(:last-child) {
        border-bottom: 1px solid var(--sfl-border);
      }
      .flag-table td {
        border: 0;
      }
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PERMISSIONS'"
    >
      <sfl-page-head
        title="Feature flags"
        lead="What is on, who sees it and where it is. A new release does not change your choice. A person gets the change with the next opening of the site. A flag only shows: what a person may do is set in Roles and permissions."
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
      } @else if (loaded()) {
        <div class="flags">
          <div class="flag-filters">
            <input
              class="k-input"
              type="search"
              autocomplete="off"
              aria-label="Search a feature flag"
              placeholder="Search by name or by what it is"
              [value]="query()"
              (input)="query.set($any($event.target).value)"
            />
            <select
              class="k-select"
              aria-label="Show"
              (change)="show($any($event.target).value)"
            >
              @for (o of filters; track o.id) {
                <option
                  [value]="o.id"
                  [selected]="o.id === filter()"
                >
                  {{ o.label }}
                </option>
              }
            </select>
            @if (longActive()) {
              <button
                sflBtn
                size="sm"
                [variant]="onlyLong() ? 'primary' : 'secondary'"
                type="button"
                data-long
                [attr.aria-pressed]="onlyLong()"
                (click)="onlyLong.set(!onlyLong())"
              >
                Long active ({{ longActive() }})
              </button>
            }
          </div>
          @if (onlyLong()) {
            <p class="k-muted k-small">
              On for everyone for three months without a change: the flag can go
              and the feature stay for good. Ask for it to be removed from the
              code.
            </p>
          }
          @for (g of groups(); track g.title) {
            <sfl-card [title]="g.title + ', on ' + g.on + ' of ' + g.all">
              <table class="k-table flag-table">
                <caption class="k-visually-hidden">
                  {{ g.title }}: what is on and who sees it
                </caption>
                <colgroup>
                  <col />
                  <col class="flag-col-on" />
                  <col class="flag-col-audience" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>On</th>
                    <th>Seen by</th>
                  </tr>
                </thead>
                <tbody>
                  @for (f of g.rows; track f.key) {
                    <tr [attr.data-flag]="f.key">
                      <td>
                        <span class="flag-name">{{ f.key }}</span>
                        <sfl-badge tone="outline">{{ f.kind }}</sfl-badge>
                        @if (f.dummy) {
                          <sfl-badge tone="neg">made up data</sfl-badge>
                        }
                        @if (f.long) {
                          <sfl-badge tone="accent">✓ long active</sfl-badge>
                        }
                        <div
                          class="k-small"
                          data-where
                        >
                          {{ f.where }}
                          @if (f.link; as link) {
                            ·
                            <a
                              class="flag-link"
                              target="_blank"
                              [routerLink]="link | sflPage"
                            >
                              {{ link }}
                            </a>
                          }
                        </div>
                        <div class="k-muted k-small">{{ f.needs }}</div>
                        @if (f.partners.length) {
                          <div class="k-muted k-small">
                            One page with {{ f.partners.join(', ') }}: both must
                            be on.
                          </div>
                        }
                        @if (f.fixed) {
                          <div class="k-muted k-small">
                            Stays on: nobody locks the admin out.
                          </div>
                        }
                      </td>
                      <td>
                        <label class="flag-on">
                          <input
                            class="k-switch"
                            type="checkbox"
                            role="switch"
                            [attr.aria-label]="'On, ' + f.key"
                            [checked]="f.enabled"
                            [disabled]="f.fixed || saving().has(f.key)"
                            (change)="turn(f.key, $any($event.target))"
                          />
                          {{ f.enabled ? 'On' : 'Off' }}
                        </label>
                        @if (f.changedAt) {
                          <div
                            class="k-muted k-small"
                            data-since
                          >
                            since
                            {{ f.changedAt | sflDate: 'time' }}
                          </div>
                        }
                      </td>
                      <td>
                        <select
                          class="k-select flag-select"
                          [attr.aria-label]="'Seen by, ' + f.key"
                          [disabled]="f.fixed || saving().has(f.key)"
                          (change)="choose(f.key, $any($event.target))"
                        >
                          @for (a of audiences; track a) {
                            <option
                              [value]="a"
                              [selected]="a === f.audience"
                            >
                              {{ labels[a] }}
                            </option>
                          }
                        </select>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </sfl-card>
          } @empty {
            <p class="k-muted">No flag matches.</p>
          }
        </div>
      }
    </div>
  `,
})
export class AdminFeaturesPageComponent {
  private readonly service = inject(FeatureAudiencesService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  /** What each flag is; whether it is on comes from the database. */
  private readonly build = inject(FEATURE_FLAGS);
  private readonly now = new Date();

  protected readonly audiences = FEATURE_AUDIENCES;
  protected readonly labels = LABELS;
  protected readonly filters = Object.entries(FILTERS).map(
    ([id, { label }]) => ({ id, label }),
  );
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly filter = signal('all');
  protected readonly onlyLong = signal(false);
  protected readonly saving = signal<ReadonlySet<FeatureKey>>(new Set());
  private readonly stored = signal<ReadonlyMap<string, FeatureAudienceRow>>(
    new Map(),
  );

  private readonly rows = computed(() =>
    FEATURE_KEYS.flatMap(key => {
      const row = this.stored().get(key);
      if (!row) return [];
      const { needs, dummy } = this.build[key];
      const fixed = FIXED_FEATURES.includes(key);
      return {
        ...row,
        ...FEATURE_PLACES[key],
        key,
        needs,
        dummy,
        fixed,
        // Made up data is not finished, and the page of the flags needs its own
        long: !dummy && !fixed && isLongActive(row, this.now),
        partners: partnersOf(key),
      };
    }),
  );
  protected readonly longActive = computed(
    () => this.rows().filter(f => f.long).length,
  );
  protected readonly groups = computed(() => {
    const words = this.query().trim().toLowerCase().replaceAll('_', ' ');
    const { has } = FILTERS[this.filter()];
    const onlyLong = this.onlyLong();
    return FEATURE_GROUPS.map(title => {
      const all = this.rows().filter(f => featureGroup(f.key) === title);
      return {
        title,
        all: all.length,
        on: all.filter(f => f.enabled).length,
        rows: all.filter(
          f =>
            has(f) &&
            (!onlyLong || f.long) &&
            `${f.key.replaceAll('_', ' ')} ${f.needs} ${f.where} ${f.link ?? ''}`
              .toLowerCase()
              .includes(words),
        ),
      };
    }).filter(g => g.rows.length);
  });

  constructor() {
    this.service
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.loaded.set(true);
        this.stored.set(new Map(result.value.map(r => [r.key, r])));
      });
  }

  protected show(id: string) {
    this.filter.set(id);
  }

  protected turn(key: FeatureKey, input: HTMLInputElement) {
    this.change(key, { enabled: input.checked }, () => {
      input.checked = this.stored().get(key)!.enabled;
    });
  }

  protected choose(key: FeatureKey, select: HTMLSelectElement) {
    const audience = select.value as FeatureAudience;
    this.change(key, { audience }, () => {
      select.value = this.stored().get(key)!.audience;
    });
  }

  /** Made up data does not reach the players by accident: asked about first. */
  private change(
    key: FeatureKey,
    input: FeatureAudienceInput,
    back: () => void,
  ) {
    const { enabled, audience } = { ...this.stored().get(key)!, ...input };
    const wide = enabled && isInAudience(['USER'], audience);
    if (!this.build[key].dummy || !wide) return this.save(key, input, back);
    const data: ConfirmDialogData = {
      title: 'This feature shows made up data',
      text: `${key} has no real data yet. Show it to: ${LABELS[audience].toLowerCase()}?`,
      confirmLabel: 'Show it',
    };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((yes?: boolean) => {
        if (yes) this.save(key, input, back);
        else back();
      });
  }

  /** Saved at once; on a refusal the choice goes back and the reason is said. */
  private save(key: FeatureKey, input: FeatureAudienceInput, back: () => void) {
    this.wait(key, true);
    this.error.set('');
    this.service
      .set(key, input)
      .pipe(toResult())
      .subscribe(result => {
        this.wait(key, false);
        if (!result.ok) {
          back();
          return this.error.set(apiErrorMessage(result.error));
        }
        this.stored.update(before => new Map(before).set(key, result.value));
        // The admin sees the change on the own site at once
        this.auth.loadFeatures();
      });
  }

  private wait(key: FeatureKey, on: boolean) {
    this.saving.update(before => {
      const saving = new Set(before);
      if (on) saving.add(key);
      else saving.delete(key);
      return saving;
    });
  }
}
