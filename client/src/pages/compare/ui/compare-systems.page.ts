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
import { EnumPlayerPosition } from '@sfl/domain';
import { COMPARE_TEXTS } from '../i18n';
import {
  formatPoints,
  pointsInGame,
  systemsTable,
} from '../model/systems-table';

/** The two rating systems side by side: every number is counted by `@sfl/domain` (S10.70). */
@Component({
  selector: 'sfl-compare-systems-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
        <p>{{ t().game }}</p>
        <div class="k-grid-sm">
          <sfl-stat
            [label]="l().systems.Ancient"
            [value]="n(won.ancient)"
          />
          <sfl-stat
            [label]="l().systems.Positional"
            [value]="n(won.positional)"
            [accent]="true"
          />
        </div>
        <p class="k-hint">
          {{
            t().outcome(
              n(won.ancient),
              n(won.positional),
              points(lost.positional)
            )
          }}
        </p>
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
  protected readonly n = numberText;
  protected readonly points = formatPoints;
  protected readonly rows = computed(() =>
    this.table().filter(r => !this.onlyDiff() || !r.same),
  );
  protected readonly won = this.example('won');
  protected readonly lost = this.example('lost');

  private example(result: 'won' | 'lost') {
    return pointsInGame(EnumPlayerPosition.Defender, result, { assists: 1 });
  }
}
