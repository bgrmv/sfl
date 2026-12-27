import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import type { MatrixCell } from '@features/captains-next';
import { CAPTAINS_TEXTS } from '../i18n';

interface Row {
  id: string;
  name: string;
  deceased: boolean;
  cells: readonly MatrixCell[];
}

/**
 * Head to head: every captain has all their games in one row (S10.216), so a pair stands twice,
 * seen from each side. On a phone, where the table would scroll sideways, the same by captain.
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
      padding: 4px 0;
      font-weight: 600;
      text-align: center;
      overflow-wrap: anywhere;
    }
    /* Many captains: the table scrolls inside the card, the names of the rows stay */
    th[scope='row'] {
      position: sticky;
      left: 0;
      z-index: 1;
      background: var(--sfl-surface);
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
    td[data-tone='self'] {
      background: var(--sfl-surface-2);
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
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .phone {
      display: none;
    }
    .phone > li {
      display: grid;
      grid-template-columns: 2fr 3fr;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .phone > li:first-child {
      border-top: 0;
    }
    .who {
      padding-top: 6px;
      font-weight: 700;
    }
    .phone ul {
      display: grid;
      gap: 4px;
    }
    .phone ul li {
      display: grid;
      grid-template-columns: 1fr 72px;
      align-items: center;
      gap: 8px;
    }
    .phone b {
      padding: 6px 0;
      border-radius: var(--sfl-radius);
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .phone [data-tone='none'] {
      grid-column: 2;
    }
    p {
      margin: 10px 0 0;
    }
    @media (max-width: 720px) {
      .k-scroll {
        display: none;
      }
      .phone {
        display: block;
      }
    }
  `,
  template: `
    <div class="k-scroll">
      <table [style.min-width.px]="(rows().length + 1) * COLUMN">
        <caption class="k-visually-hidden">
          {{ t().pairs.captionAll }}
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span class="k-visually-hidden">{{ t().ranking.captain }}</span>
            </th>
            @for (r of rows(); track r.id) {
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
          @for (r of rows(); track r.id) {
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
              @for (c of r.cells; track $index) {
                <td
                  [attr.data-tone]="c.tone"
                  [attr.aria-label]="c.label"
                >
                  @if (c.tone !== 'self') {
                    <span aria-hidden="true">
                      {{ c.tone === 'none' ? t().pairs.toPlay : c.text }}
                    </span>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>
    </div>
    <ul
      class="phone"
      [attr.aria-label]="t().pairs.captionAll"
    >
      @for (r of byCaptain(); track r.id) {
        <li>
          <span class="who">
            <sfl-person-name
              [of]="r.id"
              [text]="r.name"
            />
            &ngsp;
            @if (r.deceased) {
              <sfl-memorial-ribbon />
            }
          </span>
          <ul>
            @for (m of r.met; track m.id) {
              <li>
                <span>
                  <sfl-person-name
                    [of]="m.id"
                    [text]="m.name"
                  />
                </span>
                &ngsp;
                <b [attr.data-tone]="m.tone">{{ m.text }}</b>
              </li>
            } @empty {
              <li>
                <b data-tone="none">{{ t().pairs.toPlay }}</b>
              </li>
            }
          </ul>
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
  /** A long first name fits in one line. */
  protected readonly COLUMN = 76;
  readonly rows = input.required<readonly Row[]>();
  /** The same rows for a phone: only the opponents each captain has met. */
  protected readonly byCaptain = computed(() => {
    const rows = this.rows();
    return rows.map(r => ({
      ...r,
      met: r.cells.flatMap((c, i) =>
        c.tone === 'self' || c.tone === 'none'
          ? []
          : [
              {
                id: rows[i].id,
                name: rows[i].name,
                text: c.text,
                tone: c.tone,
              },
            ],
      ),
    }));
  });
}
