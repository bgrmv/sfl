import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The final score written down against the score of the table (GLOSSARY: Сверка счёта, S10.85;
 * board SmartSelect, "Total goals check"). Optional: a forgotten goal is seen at once.
 */
@Component({
  selector: 'sfl-wizard-score-check',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .k-hint {
      margin: 0;
    }
    .sides {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: var(--sfl-gap);
    }
    .side {
      display: grid;
      grid-template-columns: 88px minmax(0, 1fr);
      gap: 6px var(--sfl-gap);
      align-items: center;
      padding-left: var(--sfl-gap);
      border-left: 4px solid var(--team);
    }
    .side label {
      grid-column: 1 / -1;
      font-weight: 600;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      font-variant-numeric: tabular-nums;
    }
    input[aria-invalid='true'] {
      border: 2px solid var(--sfl-neg);
    }
    .result {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .ok {
      color: var(--sfl-accent);
    }
    .bad {
      color: var(--sfl-neg);
    }
  `,
  template: `
    <section
      aria-labelledby="wz-score-h"
      data-score-check
    >
      <h3 id="wz-score-h">Check the score</h3>
      <p class="k-hint">
        Optional. Write the final score of the game: a different one means a
        goal is missing in the table, and the game cannot be confirmed. A header
        counts 2, an own goal goes to the other team.
      </p>
      <div class="sides">
        @for (s of w.scoreSides(); track s.id; let i = $index) {
          <div
            class="side"
            [style.--team]="s.color"
          >
            <label [for]="'wz-final-' + i">Final score · {{ s.name }}</label>
            <input
              #field
              class="k-input"
              inputmode="numeric"
              autocomplete="off"
              maxlength="2"
              placeholder="—"
              [id]="'wz-final-' + i"
              [value]="s.written ?? ''"
              [disabled]="w.locked()"
              [attr.aria-invalid]="s.differs ? 'true' : null"
              [attr.aria-describedby]="'wz-final-result-' + i"
              (change)="
                w.setFinalScore(i, field.value);
                field.value = '' + (w.scoreSides()[i].written ?? '')
              "
            />
            <span
              class="result"
              [id]="'wz-final-result-' + i"
            >
              @if (s.differs) {
                <span
                  class="result bad"
                  role="alert"
                >
                  <sfl-icon
                    name="warn"
                    [size]="16"
                  />
                  Differs: statistics {{ s.table }}, final score {{ s.written }}
                </span>
              } @else if (s.written !== null) {
                <span class="result ok">
                  <sfl-icon
                    name="check"
                    [size]="16"
                  />
                  Matches the statistics: {{ s.table }}
                </span>
              } @else {
                Statistics: {{ s.table }}
              }
            </span>
          </div>
        }
      </div>
    </section>
  `,
})
export class WizardScoreCheckComponent {
  protected readonly w = inject(WizardState);
}
