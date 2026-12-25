import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { KIT } from '@shared/ui/kit';
import { EnumPlayerPosition } from '@sfl/domain';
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
      *sflFeature="'FF_COMPARE_SYSTEMS'"
    >
      <sfl-page-head
        title="Two systems, side by side"
        lead="What is counted in each rating. Most of the points are the same; the difference is the result of the game and own goals."
      >
        <label class="k-check">
          <input
            type="checkbox"
            [checked]="onlyDiff()"
            (change)="onlyDiff.set(!onlyDiff())"
          />
          Show only differences
        </label>
      </sfl-page-head>
      <div class="k-grid">
        <sfl-card
          flag="FF_COMPARE_SYSTEMS"
          title="Ancient (default)"
        >
          <p class="k-small">
            Points of the player only; the result of the game does not change
            them.
          </p>
          <a
            *sflPage="'/scoring'"
            sflBtn
            variant="ghost"
            routerLink="/scoring"
          >
            Read how points work
          </a>
        </sfl-card>
        <sfl-card
          flag="FF_COMPARE_SYSTEMS"
          title="Positional"
        >
          <p class="k-small">
            Adds a bonus or a penalty for the result, depending on the position.
            It exists from the season S26/27 only: earlier seasons had no
            positions and are counted in the ancient system alone.
          </p>
        </sfl-card>
      </div>
      <div class="k-row">
        <sfl-system-switch season="all" />
        <span class="k-small">
          Scoring in the tables:
          <b>{{ rating.system() }}</b>
        </span>
      </div>
      <sfl-card flag="FF_COMPARE_SYSTEMS">
        <div class="k-scroll">
          <table class="k-table">
            <caption class="k-visually-hidden">
              Metrics of the two rating systems
            </caption>
            <thead>
              <tr>
                <th>Metric</th>
                <th class="r">Ancient</th>
                <th class="r">Positional</th>
                <th>Tag</th>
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
                      {{ r.same ? 'same' : 'differs' }}
                    </sfl-badge>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </sfl-card>
      <sfl-card
        flag="FF_COMPARE_SYSTEMS"
        title="Try it: the same game in both systems"
        data-testid="try-it"
      >
        <p>
          A defender gave
          <b>1 assist</b>
          , no goals. His team
          <b>won</b>
          .
        </p>
        <div class="k-grid-sm">
          <sfl-stat
            label="Ancient"
            [value]="won.ancient"
          />
          <sfl-stat
            label="Positional"
            [value]="won.positional"
            [accent]="true"
          />
        </div>
        <p class="k-hint">
          A defender who only gave one assist earns {{ won.ancient }} in the
          ancient system, and {{ won.positional }} in the positional one after a
          win. After a loss it would be {{ lost }}.
        </p>
      </sfl-card>
    </div>
  `,
})
export class CompareSystemsPageComponent {
  protected readonly rating = inject(RatingSystemStore);
  protected readonly onlyDiff = signal(false);
  private readonly table = systemsTable();
  protected readonly rows = computed(() =>
    this.table.filter(r => !this.onlyDiff() || !r.same),
  );
  protected readonly won = this.example('won');
  protected readonly lost = formatPoints(this.example('lost').positional);

  private example(result: 'won' | 'lost') {
    return pointsInGame(EnumPlayerPosition.Defender, result, { assists: 1 });
  }
}
