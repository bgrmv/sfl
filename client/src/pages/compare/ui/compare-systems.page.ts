import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { KIT } from '@shared/ui/kit';
import { EnumPlayerPosition, type TeamResult } from '@sfl/domain';
import { COMPARE_TEXTS } from '../i18n';
import {
  ROLES,
  formatPoints,
  pointsInGame,
  systemsTable,
} from '../model/systems-table';

const RESULTS = ['won', 'draw', 'lost'] as const;

/** The two rating systems side by side: every number is counted by `@sfl/domain` (S10.70). */
@Component({
  selector: 'sfl-compare-systems-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .try {
      display: grid;
      gap: 12px;
      margin-top: 12px;
    }
    .systems {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .system {
      display: flex;
      flex-direction: column;
      padding: 16px;
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .system.new {
      border-color: var(--sfl-accent);
    }
    h3 {
      margin: 0 0 8px;
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
    }
    /* The totals stand on one line, however the words above wrap */
    dl {
      display: flex;
      flex: 1;
      flex-direction: column;
      margin: 0;
    }
    dl div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 0;
    }
    dt {
      font-size: var(--sfl-fs-sm);
    }
    dd {
      margin: 0;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    dl .total {
      margin-top: auto;
      border-top: 1px solid var(--sfl-border);
    }
    .total dd {
      font: 600 var(--sfl-fs-h1) / 1.2 var(--sfl-font-head);
    }
    @media (max-width: 720px) {
      /* Two and two, not three and one */
      .roles {
        max-width: 260px;
      }
      .system {
        padding: 12px;
      }
    }
  `,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_PUBLIC_COMPARE_SYSTEMS'"
    >
      <sfl-page-head
        [title]="t().title"
        [lead]="t().lead"
      >
        <label class="k-check">
          <input
            type="checkbox"
            [checked]="onlyDiff()"
            (change)="onlyDiff.set(!onlyDiff())"
          />
          {{ t().onlyDifferences }}
        </label>
      </sfl-page-head>
      <div class="k-grid">
        <sfl-card
          flag="FF_PUBLIC_COMPARE_SYSTEMS"
          [title]="t().ancientDefault"
        >
          <p class="k-small">
            {{ t().ancientText }}
          </p>
          <a
            *sflPage="'/scoring'"
            sflBtn
            variant="ghost"
            routerLink="/scoring"
          >
            {{ t().read }}
          </a>
        </sfl-card>
        <sfl-card
          flag="FF_PUBLIC_COMPARE_SYSTEMS"
          [title]="l().systems.Positional"
        >
          <p class="k-small">
            {{ t().positionalText }}
          </p>
        </sfl-card>
      </div>
      <div class="k-row">
        <sfl-system-switch season="all" />
        <span class="k-small">
          {{ t().now }}
          <b>{{ l().systems[rating.system()] }}</b>
        </span>
      </div>
      <sfl-card flag="FF_PUBLIC_COMPARE_SYSTEMS">
        <div class="k-scroll">
          <table class="k-table">
            <caption class="k-visually-hidden">
              {{ t().caption }}
            </caption>
            <thead>
              <tr>
                <th>{{ t().metric }}</th>
                <th class="r">{{ l().systems.Ancient }}</th>
                <th class="r">{{ l().systems.Positional }}</th>
                <th>{{ t().tag }}</th>
              </tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.id) {
                <tr [attr.data-row]="r.id">
                  <td>{{ r.metric }}</td>
                  <td class="r">{{ r.ancient }}</td>
                  <td class="r">{{ r.positional }}</td>
                  <td>
                    <sfl-badge [tone]="r.same ? 'muted' : 'accent'">
                      {{ r.same ? t().same : t().differs }}
                    </sfl-badge>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </sfl-card>
      <sfl-card
        flag="FF_PUBLIC_COMPARE_SYSTEMS"
        [title]="t().tryIt"
        data-testid="try-it"
      >
        <div class="try">
          <div class="k-row">
            <sfl-segmented
              class="roles"
              [label]="t().position"
              [options]="roles"
              [labels]="roleNames()"
              [value]="role()"
              (changed)="pickRole($event)"
            />
            <sfl-segmented
              [label]="t().resultOfGame"
              [options]="results"
              [labels]="t().results"
              [value]="result()"
              (changed)="pickResult($event)"
            />
          </div>
          <p>{{ t().game[result()] }}</p>
          <div
            class="systems"
            aria-live="polite"
          >
            @for (s of example(); track s.system) {
              <section
                class="system"
                [class.new]="s.system === 'Positional'"
                [attr.data-system]="s.system"
              >
                <h3>{{ l().systems[s.system] }}</h3>
                <dl>
                  <div>
                    <dt>{{ t().own }}</dt>
                    <dd>{{ points(s.own) }}</dd>
                  </div>
                  <div>
                    <dt>{{ t().bonus }}</dt>
                    <dd>{{ points(s.bonus) }}</dd>
                  </div>
                  <div class="total">
                    <dt>{{ t().total }}</dt>
                    <dd>{{ n(s.total) }}</dd>
                  </div>
                </dl>
              </section>
            }
          </div>
        </div>
      </sfl-card>
    </div>
  `,
})
export class CompareSystemsPageComponent {
  protected readonly rating = inject(RatingSystemStore);
  protected readonly onlyDiff = signal(false);
  private readonly table = computed(() => systemsTable());
  protected readonly t = computed(() => COMPARE_TEXTS().systems);
  protected readonly l = LEAGUE_TEXTS;
  /** The total, with a real minus. */
  protected readonly n = (value: number) =>
    value < 0 ? formatPoints(value) : numberText(value);
  protected readonly points = formatPoints;
  protected readonly rows = computed(() =>
    this.table().filter(r => !this.onlyDiff() || !r.same),
  );

  protected readonly roles = ROLES.map(([role]) => role);
  protected readonly roleNames = computed(() =>
    Object.fromEntries(
      ROLES.map(([role, name]) => [role, this.l().positions[name]]),
    ),
  );
  protected readonly results = RESULTS;
  protected readonly role = signal(EnumPlayerPosition.Defender);
  protected readonly result = signal<TeamResult>('won');
  /** One assist in the chosen role and result, in both systems (S10.223). */
  protected readonly example = computed(() => {
    const points = pointsInGame(this.role(), this.result(), { assists: 1 });
    return (
      [
        ['Ancient', 'ancient'],
        ['Positional', 'positional'],
      ] as const
    ).map(([system, key]) => ({
      system,
      own: points.own[key],
      bonus: points.bonus[key],
      total: points[key],
    }));
  });

  protected pickRole(value: string) {
    const role = this.roles.find(r => r === value);
    if (role) this.role.set(role);
  }
  protected pickResult(value: string) {
    const result = RESULTS.find(r => r === value);
    if (result) this.result.set(result);
  }
}
