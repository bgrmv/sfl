import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FEATURE_AUDIENCES, FIXED_FEATURES } from '@sfl/schemas';
import type { FeatureAudience } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { FEATURE_FLAGS, type FeatureKey } from '@shared/config/feature-flags';
import { KIT } from '@shared/ui/kit';
import { FeatureAudiencesService } from '../api/feature-audiences.service';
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
 * Feature flags (S8.29, ADR 0037): who sees each feature. A choice is saved at once
 * and works without a release. "As released" is the value the release came with.
 */
@Component({
  selector: 'sfl-admin-feature-flags',
  imports: [...KIT],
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
          Who sees each feature. A person gets the change with the next opening
          of the site. A flag only shows: what a person may do is set above.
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
                      @if (f.audience) {
                        <sfl-badge tone="outline">changed</sfl-badge>
                      }
                      @if (f.dummy) {
                        <sfl-badge tone="neg">made up data</sfl-badge>
                      }
                      <div class="k-muted k-small">{{ f.needs }}</div>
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
                        (change)="set(f.key, $any($event.target))"
                      >
                        <option
                          value=""
                          [selected]="!f.audience"
                        >
                          As released: {{ f.released ? 'everyone' : 'nobody' }}
                        </option>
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
          <p class="k-muted">No flag matches the search.</p>
        }
      }
    </section>
  `,
})
export class AdminFeatureFlagsComponent {
  private readonly service = inject(FeatureAudiencesService);
  private readonly auth = inject(AuthService);
  /** The values of the build, without what the owner moved. */
  private readonly build = inject(FEATURE_FLAGS);

  protected readonly audiences = FEATURE_AUDIENCES;
  protected readonly labels = LABELS;
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly saving = signal<ReadonlySet<FeatureKey>>(new Set());
  private readonly moved = signal<ReadonlyMap<string, FeatureAudience>>(
    new Map(),
  );

  private readonly rows = computed(() =>
    FEATURE_KEYS.map(key => ({
      key,
      needs: this.build[key].needs,
      dummy: this.build[key].dummy,
      released: this.build[key].enabled,
      fixed: FIXED_FEATURES.includes(key),
      audience: this.moved().get(key) ?? null,
    })),
  );
  protected readonly groups = computed(() => {
    const words = this.query().trim().toLowerCase().replaceAll('_', ' ');
    const found = this.rows().filter(f =>
      `${f.key.replaceAll('_', ' ')} ${f.needs}`.toLowerCase().includes(words),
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
        this.moved.set(
          new Map(
            result.value.flatMap(r =>
              r.audience ? [[r.key, r.audience]] : [],
            ),
          ),
        );
      });
  }

  /** Saved at once; on a refusal the choice goes back and the reason is said. */
  protected set(key: FeatureKey, select: HTMLSelectElement) {
    const audience = (select.value || null) as FeatureAudience | null;
    this.wait(key, true);
    this.error.set('');
    this.service
      .set(key, audience)
      .pipe(toResult())
      .subscribe(result => {
        this.wait(key, false);
        if (!result.ok) {
          select.value = this.moved().get(key) ?? '';
          return this.error.set(apiErrorMessage(result.error));
        }
        this.moved.update(before => {
          const moved = new Map(before);
          if (result.value.audience) moved.set(key, result.value.audience);
          else moved.delete(key);
          return moved;
        });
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
