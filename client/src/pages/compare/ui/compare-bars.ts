import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { COMPARE_TEXTS } from '../i18n';
import { barsOf, type CompareRow } from '../model/people-view';

/**
 * The numbers of two people as bars that meet at the name of the measure (S10.194). A table for a
 * screen reader. The better number has a line under it and a hidden word, not the colour alone.
 */
@Component({
  selector: 'sfl-compare-bars',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    tbody tr + tr {
      border-top: 1px solid var(--sfl-border);
    }
    td,
    th {
      padding: 11px 0;
    }
    th[scope='row'] {
      padding-inline: 14px;
      font: 600 var(--sfl-fs-sm) / 1.3 var(--sfl-font-body);
      text-align: center;
    }
    col.measure {
      width: 190px;
    }
    .cell {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .b .cell {
      flex-direction: row-reverse;
    }
    .value {
      flex: none;
      width: 56px;
      font: 600 24px / 1.2 var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .b .value {
      text-align: right;
    }
    .value.lead > span:first-child {
      color: var(--sfl-accent);
      border-bottom: 2px solid var(--sfl-accent);
    }
    .track {
      display: flex;
      flex: 1;
      justify-content: flex-end;
      height: 14px;
      border-radius: 2px;
      background: var(--sfl-surface-2);
    }
    .b .track {
      justify-content: flex-start;
    }
    .bar {
      box-sizing: border-box;
      border-radius: 2px;
      background: var(--side);
    }
    /* Below zero: the size is there, but it is not something to have more of */
    .bar.below {
      border: 2px solid var(--side);
      background: none;
    }
    .level {
      display: block;
      font-weight: 400;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    p {
      margin: 12px 0 0;
    }
    @media (max-width: 720px) {
      col.measure {
        width: 106px;
      }
      th[scope='row'] {
        padding-inline: 6px;
        font-size: var(--sfl-fs-xs);
      }
      /* The number over its bar: beside it, half of the bar would be gone */
      .cell,
      .b .cell {
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
      }
      .value {
        width: auto;
        font-size: 20px;
      }
      .track {
        flex: none;
        height: 12px;
      }
    }
  `,
  template: `
    <table>
      <caption class="k-visually-hidden">
        {{ caption() }}
      </caption>
      <colgroup>
        <col />
        <col class="measure" />
        <col />
      </colgroup>
      <thead class="k-visually-hidden">
        <tr>
          <th scope="col">
            <sfl-person-name
              [of]="aPerson()"
              [text]="aName()"
            />
          </th>
          <th scope="col">{{ t().measure }}</th>
          <th scope="col">
            <sfl-person-name
              [of]="bPerson()"
              [text]="bName()"
            />
          </th>
        </tr>
      </thead>
      <tbody>
        @for (r of drawn(); track r.row.t) {
          <tr>
            @for (s of r.sides; track s.key) {
              @if (s.key === 'b') {
                <th scope="row">
                  {{ r.row.t }}
                  @if (r.row.metric; as metric) {
                    <sfl-metric-hint [metric]="metric" />
                  }
                  @if (r.note) {
                    <span
                      class="level"
                      data-note
                    >
                      {{ r.note }}
                    </span>
                  }
                </th>
              }
              <td [class.b]="s.key === 'b'">
                <div class="cell">
                  <span
                    class="value"
                    [class.lead]="r.row.better === s.key"
                  >
                    <span>{{ s.text }}</span>
                    @if (r.row.better === s.key) {
                      <span class="k-visually-hidden">, {{ t().better }}</span>
                    }
                  </span>
                  <span
                    class="track"
                    aria-hidden="true"
                  >
                    <span
                      class="bar"
                      [class.below]="s.bar.below"
                      [style.--side]="s.color"
                      [style.width.%]="s.bar.width"
                    ></span>
                  </span>
                </div>
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
    <p class="k-hint">
      {{ t().hint }}
      @if (below()) {
        {{ t().below }}
      }
    </p>
  `,
})
export class CompareBarsComponent {
  readonly rows = input.required<readonly CompareRow[]>();
  protected readonly t = computed(() => COMPARE_TEXTS().bars);
  readonly caption = input.required<string>();
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly aPerson = input<string | null>(null);
  readonly bPerson = input<string | null>(null);

  protected readonly drawn = computed(() =>
    this.rows().map(row => {
      const [a, b] = barsOf(row);
      return {
        row,
        note:
          row.a === null || row.b === null
            ? this.t().noGames
            : row.better === null
              ? this.t().level
              : row.lessIsBetter
                ? this.t().less
                : '',
        sides: [
          { key: 'a', text: row.fa, bar: a, color: 'var(--sfl-team-yellow)' },
          { key: 'b', text: row.fb, bar: b, color: 'var(--sfl-team-red)' },
        ],
      };
    }),
  );
  protected readonly below = computed(() =>
    this.drawn().some(r => r.sides.some(s => s.bar.below)),
  );
}
