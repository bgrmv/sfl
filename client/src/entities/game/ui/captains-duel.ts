import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { SystemDuel } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { differenceText, duelRows } from '../lib/duel-rows';

/**
 * The two captains face to face (board CaptainsDuel, S10.149): facts of the games before this
 * one, the better value marked by more than the colour.
 */
@Component({
  selector: 'sfl-captains-duel',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The board is dark in the light theme too (S10.50)
  host: { 'data-theme': 'dark' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      background: var(--sfl-score-bg);
      border-radius: var(--sfl-radius);
    }
    p {
      margin: 0;
    }
    .vs {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: var(--sfl-gap);
      font: 700 var(--sfl-fs-h2) / 1.1 var(--sfl-font-head);
      letter-spacing: 0.03em;
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    /* A name of two long words fits its half of a phone */
    @media (max-width: 520px) {
      .vs {
        font-size: var(--sfl-fs-h3);
      }
    }
    .vs .a {
      text-align: right;
    }
    .vs .mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    tr {
      border-top: 1px solid var(--sfl-border);
    }
    td {
      padding: 8px;
      font: 400 var(--sfl-fs-h2-compact) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    td:first-child {
      text-align: right;
    }
    @media (max-width: 480px) {
      .vs {
        gap: 8px;
        font-size: var(--sfl-fs-h3);
      }
      .vs .mark {
        width: 36px;
        height: 36px;
      }
      td {
        padding: 8px 4px;
        font-size: var(--sfl-fs-h3);
        white-space: nowrap;
      }
    }
    td.lead {
      font-weight: 700;
      color: var(--sfl-accent);
    }
    td.lead::after {
      content: '';
      display: block;
      width: 40px;
      height: 2px;
      margin-top: 2px;
      background: var(--sfl-accent);
    }
    td:first-child.lead::after {
      margin-left: auto;
    }
    th {
      width: 34%;
      padding: 8px 6px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .difference {
      font-weight: 700;
      text-align: center;
    }
    .met {
      display: flex;
      justify-content: space-between;
      gap: var(--sfl-gap);
      font-weight: 700;
    }
    .times {
      text-align: center;
    }
    .bar {
      display: flex;
      height: 14px;
      gap: 2px;
      border-radius: 2px;
      overflow: hidden;
    }
    .bar .draws {
      background: var(--sfl-muted);
    }
  `,
  template: `
    @let d = duel();
    <div
      class="vs"
      aria-hidden="true"
    >
      <span class="a">{{ aName() }}</span>
      <span class="mark">VS</span>
      <span>{{ bName() }}</span>
    </div>
    <table>
      <caption class="k-visually-hidden">
        {{ aName() }} and {{ bName() }} compared
      </caption>
      <thead class="k-visually-hidden">
        <tr>
          <th scope="col">{{ aName() }}</th>
          <th scope="col">Measure</th>
          <th scope="col">{{ bName() }}</th>
        </tr>
      </thead>
      <tbody>
        @for (r of rows(); track r.label) {
          <tr>
            <td [class.lead]="r.lead === 'a'">{{ r.a }}</td>
            <th scope="row">{{ r.label }}</th>
            <td [class.lead]="r.lead === 'b'">{{ r.b }}</td>
          </tr>
        }
      </tbody>
    </table>
    @if (difference(); as text) {
      <p
        class="difference"
        data-difference
      >
        {{ text }}
      </p>
    }
    @for (name of newcomers(); track name) {
      <p
        class="k-hint"
        data-newcomer
      >
        {{ name }} has no published games before this one.
      </p>
    }
    @if (d.meetings.games) {
      <p
        class="k-muted times"
        data-meetings
      >
        Met {{ d.meetings.games }}
        {{ d.meetings.games === 1 ? 'time' : 'times' }} as captains, draws
        {{ d.meetings.draws }}
      </p>
      <div class="met">
        <span>{{ aName() }} {{ d.meetings.aWins }}</span>
        <span>{{ d.meetings.bWins }} {{ bName() }}</span>
      </div>
      <div
        class="bar"
        aria-hidden="true"
      >
        <span
          [style.background]="aColor()"
          [style.flex]="d.meetings.aWins"
        ></span>
        <span
          class="draws"
          [style.flex]="d.meetings.draws"
        ></span>
        <span
          [style.background]="bColor()"
          [style.flex]="d.meetings.bWins"
        ></span>
      </div>
    } @else {
      <p class="k-muted">First meeting of the two as captains.</p>
    }
    <p class="k-hint">
      By the published games before this one. The better value is bold and
      yellow with a line under it. Captain points are the points a player made
      in the games where he led a team.
    </p>
  `,
})
export class CaptainsDuelComponent {
  readonly duel = input.required<SystemDuel>();
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();

  protected readonly rows = computed(() => duelRows(this.duel()));
  protected readonly difference = computed(() =>
    differenceText(this.duel().difference, this.aName(), this.bName()),
  );
  protected readonly newcomers = computed(() => [
    ...(this.duel().a ? [] : [this.aName()]),
    ...(this.duel().b ? [] : [this.bName()]),
  ]);
}
