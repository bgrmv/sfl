import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { FEATURE_AUDIENCES, FIXED_FEATURES, startAudience } from '@sfl/schemas';
import type { FeatureAudience } from '@sfl/schemas';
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
import { FEATURE_PLACES, partnersOf } from '../model/feature-places';
import { FEATURE_GROUPS, featureGroup } from '../model/feature-groups';

const LABELS: Readonly<Record<FeatureAudience, string>> = {
  NOBODY: 'Nobody',
  ADMIN: 'Admin only',
  EDITOR: 'Editor and higher',
  MODERATOR: 'Moderator and higher',
  USER: 'Everyone signed in',
  EVERYONE: 'Everyone',
};

/**
 * Feature flags (S8.29, S10.171, ADR 0038): who sees each feature, what it is and where.
 * A choice is saved at once in the database and works without a release.
 */
@Component({
  selector: 'sfl-admin-feature-flags',
  imports: [RouterLink, ...KIT],
  providers: [FeatureAudiencesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      margin-top: var(--sfl-gap-lg);
    }
    .flags {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    .flag-table {
      table-layout: fixed;
      width: 100%;
    }
    .flag-col-audience {
      width: 15rem;
    }
    .flag-name {
      overflow-wrap: anywhere;
    }
    .flag-link[href] {
      color: var(--sfl-link);
    }
    .flag-select {
      width: 100%;
    }
    .flag-table sfl-badge {
      margin-left: 0.5rem;
    }
    /* A phone: the choice stands under the name, so neither is cut */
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
    <section
      class="flags"
      aria-labelledby="feature-flags"
    >
      <div>
        <h2 id="feature-flags">Feature flags</h2>
        <p class="k-muted">
          Who sees each feature and where it is. Kept in the database: a new
          release does not change your choice. A person gets the change with the
          next opening of the site. A flag only shows: what a person may do is
          set above.
        </p>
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
      } @else if (loaded()) {
        <input
          class="k-input"
          type="search"
          autocomplete="off"
          aria-label="Search a feature flag"
          placeholder="Search by name or by what it is"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
        @for (g of groups(); track g.title) {
          <sfl-card [title]="g.title">
            <table class="k-table flag-table">
              <caption class="k-visually-hidden">
                {{ g.title }}: who sees each feature
              </caption>
              <colgroup>
                <col />
                <col class="flag-col-audience" />
              </colgroup>
              <thead>
                <tr>
                  <th>Feature</th>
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
                      @if (f.audience !== f.start) {
                        <div class="k-muted k-small">
                          At first: {{ labels[f.start] }}
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </sfl-card>
        } @empty {
          <p class="k-muted">No flag matches the search.</p>
        }
      }
    </section>
  `,
})
export class AdminFeatureFlagsComponent {
  private readonly service = inject(FeatureAudiencesService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  /** What the flags started with: the values of the build. */
  private readonly build = inject(FEATURE_FLAGS);

  protected readonly audiences = FEATURE_AUDIENCES;
  protected readonly labels = LABELS;
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly saving = signal<ReadonlySet<FeatureKey>>(new Set());
  private readonly stored = signal<ReadonlyMap<string, FeatureAudience>>(
    new Map(),
  );

  private readonly rows = computed(() =>
    FEATURE_KEYS.filter(key => this.stored().has(key)).map(key => ({
      key,
      needs: this.build[key].needs,
      dummy: this.build[key].dummy,
      start: startAudience(this.build[key].enabled),
      fixed: FIXED_FEATURES.includes(key),
      audience: this.stored().get(key)!,
      partners: partnersOf(key),
      ...FEATURE_PLACES[key],
    })),
  );
  protected readonly groups = computed(() => {
    const words = this.query().trim().toLowerCase().replaceAll('_', ' ');
    const found = this.rows().filter(f =>
      `${f.key.replaceAll('_', ' ')} ${f.needs} ${f.where} ${f.link ?? ''}`
        .toLowerCase()
        .includes(words),
    );
    return FEATURE_GROUPS.map(title => ({
      title,
      rows: found.filter(f => featureGroup(f.key) === title),
    })).filter(g => g.rows.length);
  });

  constructor() {
    this.service
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.loaded.set(true);
        this.stored.set(new Map(result.value.map(r => [r.key, r.audience])));
      });
  }

  /** Made up data does not reach the players by accident: asked about first. */
  protected choose(key: FeatureKey, select: HTMLSelectElement) {
    const audience = select.value as FeatureAudience;
    const wide = audience === 'USER' || audience === 'EVERYONE';
    if (!this.build[key].dummy || !wide)
      return this.save(key, audience, select);
    const data: ConfirmDialogData = {
      title: 'This feature shows made up data',
      text: `${key} has no real data yet. Show it to: ${LABELS[audience].toLowerCase()}?`,
      confirmLabel: 'Show it',
    };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((yes?: boolean) => {
        if (yes) this.save(key, audience, select);
        else select.value = this.stored().get(key)!;
      });
  }

  /** Saved at once; on a refusal the choice goes back and the reason is said. */
  private save(
    key: FeatureKey,
    audience: FeatureAudience,
    select: HTMLSelectElement,
  ) {
    this.wait(key, true);
    this.error.set('');
    this.service
      .set(key, audience)
      .pipe(toResult())
      .subscribe(result => {
        this.wait(key, false);
        if (!result.ok) {
          select.value = this.stored().get(key)!;
          return this.error.set(apiErrorMessage(result.error));
        }
        this.stored.update(before =>
          new Map(before).set(key, result.value.audience),
        );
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
