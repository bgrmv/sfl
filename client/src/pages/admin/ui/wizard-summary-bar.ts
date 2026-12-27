import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, TeamNameComponent } from '@shared/ui/kit';
import type { SummarySide } from '../model/wizard-summary';

/**
 * The bar on top of the wizard (board SummaryBar): the two teams with their players, goals,
 * headers and assists, the score and the estimate of the win chance. It stays on top while the
 * steps scroll.
 */
@Component({
  selector: 'sfl-wizard-summary-bar',
  imports: [IconComponent, TeamNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      position: sticky;
      top: env(safe-area-inset-top, 0px);
      z-index: 20;
    }
    section {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 10px var(--sfl-gap-lg);
      padding: 10px var(--sfl-pad-card);
      background: var(--sfl-score-bg);
      color: var(--sfl-text);
      border-bottom: 4px solid var(--sfl-accent);
      border-radius: var(--sfl-radius) var(--sfl-radius) 0 0;
      font-size: var(--sfl-fs-xs);
    }
    .side {
      flex: 1 1 240px;
      max-width: 420px;
      display: flex;
      align-items: center;
      gap: var(--sfl-gap);
      justify-content: flex-end;
    }
    .side.b {
      order: 2;
      flex-direction: row-reverse;
      justify-content: flex-start;
    }
    .side.b .info {
      align-items: flex-end;
    }
    .info {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .name {
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 4px 14px;
      font-variant-numeric: tabular-nums;
    }
    li {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: var(--sfl-muted);
    }
    li strong {
      color: var(--sfl-text);
    }
    .mid {
      order: 1;
      flex: 0 1 300px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .score {
      font: 700 var(--sfl-fs-h1) / 1 var(--sfl-font-head);
      color: var(--sfl-accent);
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.02em;
    }
    .chance {
      width: 100%;
    }
    .chance .row {
      display: flex;
      justify-content: space-between;
      font-size: var(--sfl-fs-label);
      font-variant-numeric: tabular-nums;
    }
    .chance .cap {
      color: var(--sfl-muted);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .bar {
      display: flex;
      height: 6px;
      margin-top: 3px;
      border-radius: 3px;
      overflow: hidden;
      background: var(--sfl-border);
    }
    .bar .a {
      background: var(--sfl-team-yellow);
    }
    .bar .b {
      background: var(--sfl-team-red);
    }
  `,
  template: `
    <section
      aria-label="Game summary"
      data-theme="dark"
    >
      @for (s of sides(); track s.id; let i = $index) {
        <div
          class="side"
          [class.b]="i === 1"
        >
          <sfl-icon
            [style.color]="s.color"
            name="crest"
            [size]="34"
          />
          <div class="info">
            <div class="name">
              <sfl-team-name
                [name]="s.name"
                [person]="s.captainId"
              />
            </div>
            <ul [attr.aria-label]="'Numbers of ' + s.name">
              <li>
                <sfl-icon
                  name="players"
                  [size]="16"
                />
                <strong>{{ s.players }}</strong>
                players
              </li>
              <li>
                <sfl-icon
                  name="goal"
                  [size]="16"
                />
                <strong>{{ s.goals }}</strong>
                goals
              </li>
              <li>
                <sfl-icon
                  name="ball"
                  [size]="16"
                />
                <strong>{{ s.heads }}</strong>
                headers
              </li>
              <li>
                <sfl-icon
                  name="assist"
                  [size]="16"
                />
                <strong>{{ s.assists }}</strong>
                assists
              </li>
            </ul>
          </div>
        </div>
      }
      <div class="mid">
        <span
          class="score"
          aria-label="Score"
        >
          {{ score()[0] }} : {{ score()[1] }}
        </span>
        @if (chance(); as c) {
          <div
            class="chance"
            role="group"
            [attr.aria-label]="
              'Win chance estimate: ' +
              sides()[0].name +
              ' ' +
              c.a +
              ' percent, ' +
              sides()[1].name +
              ' ' +
              c.b +
              ' percent'
            "
          >
            <div class="row">
              <strong>{{ c.a }}%</strong>
              <span class="cap">Win chance · estimate</span>
              <strong>{{ c.b }}%</strong>
            </div>
            <div
              class="bar"
              aria-hidden="true"
            >
              <span
                class="a"
                [style.width.%]="c.a"
                [style.background]="sides()[0]?.color"
              ></span>
              <span
                class="b"
                [style.width.%]="c.b"
                [style.background]="sides()[1]?.color"
              ></span>
            </div>
          </div>
        }
      </div>
    </section>
  `,
})
export class WizardSummaryBarComponent {
  readonly sides = input.required<readonly SummarySide[]>();
  readonly score = input.required<readonly [number, number]>();
  readonly chance = input<{ a: number; b: number } | null>(null);
}
