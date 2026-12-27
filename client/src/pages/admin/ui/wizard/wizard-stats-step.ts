import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { adminNameOf } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardScoreCheckComponent } from './wizard-score-check';
import { WizardStatsTableComponent } from './wizard-stats-table';

/** Step 4 (board Stats): the totals of every player, the source of the goal order. */
@Component({
  selector: 'sfl-wizard-stats-step',
  imports: [WizardScoreCheckComponent, WizardStatsTableComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .wz-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-legend li {
      padding: 2px 10px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .wz-todo {
      display: flex;
      gap: 8px;
      align-items: center;
      border-color: var(--sfl-accent);
    }
    .wz-todo sfl-icon {
      color: var(--sfl-accent);
    }
  `,
  template: `
    <ul
      class="wz-legend"
      aria-label="Legend"
    >
      @for (item of w.legend; track item) {
        <li>{{ item }}</li>
      }
    </ul>
    @if (w.withoutPosition().length) {
      <p
        class="k-callout wz-todo"
        role="status"
      >
        <sfl-icon
          name="info"
          [size]="16"
        />
        <span>
          <b>
            <sfl-person-name
              [of]="w.withoutPosition()[0].playerId"
              [text]="adminNameOf(w.withoutPosition()[0].playerData)"
            />
            &ngsp;
            @if (w.withoutPosition().length > 1) {
              and {{ w.withoutPosition().length - 1 }} more
            }
            without a position.
          </b>
          Publishing needs a position for every player; the empty ones are
          marked in red.
        </span>
      </p>
    }
    <!-- Two goalkeepers (P-10, S10.130): one in each team in each half -->
    @if (w.goalkeeperProblems().length) {
      <p
        class="k-callout wz-todo"
        role="status"
        data-goalkeepers
      >
        <sfl-icon
          name="info"
          [size]="16"
        />
        <span>
          <b>
            @for (v of w.goalkeeperProblems(); track $index; let last = $last) {
              {{ w.goalkeeperText(v) }}{{ last ? '.' : ' · ' }}
            }
          </b>
          Publishing needs exactly one goalkeeper in each team in each half.
        </span>
      </p>
    }
    <sfl-wizard-stats-table />
    <sfl-wizard-score-check *sflFeature="'FF_ADMIN_WIZARD_SCORE_CHECK'" />
  `,
})
export class WizardStatsStepComponent {
  protected readonly adminNameOf = adminNameOf;
  protected readonly w = inject(WizardState);

  constructor() {
    // One position for each half (P-07, P-08): the rows that break it are straightened at once
    effect(() => {
      this.w.rows();
      this.w.locked();
      this.w.byHalves();
      untracked(() => this.w.fixHalves());
    });
  }
}
