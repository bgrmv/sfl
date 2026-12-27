import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import type { MatrixCell, MetPair } from '@features/captains-next';
import { CAPTAINS_TEXTS } from '../i18n';

interface Row {
  id: string;
  name: string;
  deceased: boolean;
  cells: readonly MatrixCell[];
}

/**
 * Head to head, each pair once (S10.190): the upper half of the table on a wide screen, the list
 * of the pairs that met on a phone, where the table would scroll sideways.
 */
@Component({
  selector: 'sfl-captains-pairs',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    table {
      width: 100%;
      border-collapse: separate;
      border-spacing: 4px;
      table-layout: fixed;
      font-size: var(--sfl-fs-xs);
    }
    th {
      padding: 4px 2px;
      font-weight: 600;
      text-align: center;
      overflow-wrap: anywhere;
    }
    th[scope='row'] {
      text-align: left;
    }
    td {
      height: 44px;
      padding: 0;
      border-radius: var(--sfl-radius);
      text-align: center;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    [data-tone='none'] {
      border: 1px dashed var(--sfl-border);
      font-weight: 400;
      color: var(--sfl-muted);
    }
    [data-tone='lead'] {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    [data-tone='trail'] {
      border: 2px solid var(--sfl-neg);
      color: var(--sfl-neg);
    }
    [data-tone='even'] {
      background: var(--sfl-chip);
    }
    ul {
      display: none;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 1fr 72px 1fr;
      align-items: center;
      gap: 8px;
      font-weight: 600;
    }
    li > :first-child {
      text-align: right;
    }
    li b {
      padding: 6px 0;
      border-radius: var(--sfl-radius);
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    p {
      margin: 10px 0 0;
    }
    @media (max-width: 720px) {
      .k-scroll {
        display: none;
      }
      ul {
        display: grid;
      }
    }
  `,
  template: `
    <div class="k-scroll">
      <table>
        <caption class="k-visually-hidden">
          {{ t().pairs.caption }}
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span class="k-visually-hidden">{{ t().ranking.captain }}</span>
            </th>
            @for (r of rows().slice(1); track r.id) {
              <th scope="col">
                <sfl-person-name
                  [of]="r.id"
                  [text]="r.name"
                />
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of half(); track r.id) {
            <tr>
              <th scope="row">
                <sfl-person-name
                  [of]="r.id"
                  [text]="r.name"
                />
                &ngsp;
                @if (r.deceased) {
                  <sfl-memorial-ribbon />
                }
              </th>
              @if (r.skip) {
                <td [attr.colspan]="r.skip"></td>
              }
              @for (c of r.cells; track $index) {
                <td
                  [attr.data-tone]="c.tone"
                  [attr.aria-label]="c.label"
                >
                  <span aria-hidden="true">
                    {{ c.tone === 'none' ? t().pairs.toPlay : c.text }}
                  </span>
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    <ul [attr.aria-label]="t().pairs.list">
      @for (m of met(); track m.aId + m.bId) {
        <li>
          <span>
            <sfl-person-name
              [of]="m.aId"
              [text]="m.a"
            />
          </span>
          &ngsp;
          <b [attr.data-tone]="m.tone">{{ m.text }}</b>
          <span>
            <sfl-person-name
              [of]="m.bId"
              [text]="m.b"
            />
          </span>
        </li>
      }
    </ul>
    <p class="k-hint">
      {{ t().pairs.hint }}
    </p>
  `,
})
export class CaptainsPairsComponent {
  protected readonly t = CAPTAINS_TEXTS;
  readonly rows = input.required<readonly Row[]>();
  readonly met = input.required<readonly MetPair[]>();
  /** The upper half of the table; the last captain has nobody left. */
  protected readonly half = computed(() =>
    this.rows()
      .slice(0, -1)
      .map((r, i) => ({ ...r, skip: i, cells: r.cells.slice(i + 1) })),
  );
}
