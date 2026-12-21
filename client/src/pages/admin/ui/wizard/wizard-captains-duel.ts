import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The two captains face to face (board CaptainsDuel): facts of past games, the better value
 * marked. It stands on the review, not on the choice of the captains (owner 2026-12-21).
 */
@Component({
  selector: 'sfl-wizard-captains-duel',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .wz-duel {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      background: var(--sfl-score-bg);
      border-radius: var(--sfl-radius);
    }
    .wz-duel-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .wz-duel h3 {
      margin: 0;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-vs {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: var(--sfl-gap);
      font: 700 var(--sfl-fs-h2) / 1.1 var(--sfl-font-head);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .wz-vs .b {
      text-align: right;
    }
    .wz-vs .vs {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wz-duel table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    .wz-duel tr {
      border-top: 1px solid var(--sfl-border);
    }
    .wz-duel td {
      padding: 8px;
      font: 400 var(--sfl-fs-h2-compact) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .wz-duel td:first-child {
      text-align: right;
    }
    .wz-duel td.lead {
      font-weight: 700;
      color: var(--sfl-accent);
    }
    .wz-duel td.lead::after {
      content: '';
      display: block;
      width: 40px;
      height: 2px;
      margin-top: 2px;
      background: var(--sfl-accent);
    }
    .wz-duel td:first-child.lead::after {
      margin-left: auto;
    }
    .wz-duel th {
      width: 34%;
      padding: 8px 6px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-met {
      display: flex;
      height: 28px;
      gap: 2px;
      border-radius: var(--sfl-radius);
      overflow: hidden;
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
    }
    .wz-met span {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
    }
    .wz-met .a {
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wz-met .d {
      background: var(--sfl-chip);
    }
    .wz-met .b {
      box-shadow: inset 0 0 0 1px var(--sfl-muted);
    }
  `,
  template: `
    @if (w.duel(); as d) {
      <section
        id="wz-duel"
        class="wz-duel"
        aria-labelledby="wz-duel-h"
      >
        <div class="wz-duel-head">
          <h3 id="wz-duel-h">Captains duel · {{ w.period() }}</h3>
          <sfl-segmented
            label="Statistics of the captains"
            [options]="w.periods"
            [value]="w.period()"
            (changed)="w.period.set($any($event))"
          />
          <sfl-system-switch
            [season]="w.period() === 'Season' ? w.game().season : 'all'"
          />
        </div>
        <div
          class="wz-vs"
          aria-hidden="true"
        >
          <span>{{ d.a }}</span>
          <span class="vs">VS</span>
          <span class="b">{{ d.b }}</span>
        </div>
        <table>
          <caption class="k-visually-hidden">
            {{ d.a }} and {{ d.b }} compared
          </caption>
          <thead class="k-visually-hidden">
            <tr>
              <th scope="col">{{ d.a }}</th>
              <th scope="col">Measure</th>
              <th scope="col">{{ d.b }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of d.rows; track r.label) {
              <tr>
                <td [class.lead]="r.lead === 'a'">{{ r.a }}</td>
                <th scope="row">{{ r.label }}</th>
                <td [class.lead]="r.lead === 'b'">{{ r.b }}</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="k-hint">
          The better value is bold and yellow with a line under it.
        </p>
        @if (d.met.games) {
          <h3>When they met · {{ d.met.games }} games</h3>
          <div
            class="wz-met"
            role="img"
            [attr.aria-label]="
              d.a +
              ' ' +
              d.met.aWins +
              ' wins, ' +
              d.met.draws +
              ' draws, ' +
              d.b +
              ' ' +
              d.met.bWins +
              ' wins'
            "
          >
            @if (d.met.aWins) {
              <span
                class="a"
                [style.flex]="d.met.aWins"
              >
                {{ d.a }} {{ d.met.aWins }}
              </span>
            }
            @if (d.met.draws) {
              <span
                class="d"
                [style.flex]="d.met.draws"
              >
                {{ d.met.draws }}
              </span>
            }
            @if (d.met.bWins) {
              <span
                class="b"
                [style.flex]="d.met.bWins"
              >
                {{ d.b }} {{ d.met.bWins }}
              </span>
            }
          </div>
        } @else {
          <h3>First meeting of the two</h3>
        }
      </section>
    }
  `,
})
export class WizardCaptainsDuelComponent {
  protected readonly w = inject(WizardState);
}
