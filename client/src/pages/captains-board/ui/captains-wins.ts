import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PlayerChipComponent, signed } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import type { LedRecord } from '@features/captains-next';
import { percentText } from '@shared/i18n';
import { CAPTAINS_TEXTS } from '../i18n';

export interface CaptainRow extends LedRecord {
  name: string;
  ini: string;
  avatar: string | null;
  deceased: boolean;
  rank: number;
  rate: number;
  first: number | null;
  second: number | null;
  pm: number | null;
}

/** A place in the ranking takes this many games as captain. */
export const RANKED_FROM = 5;

/**
 * Who wins more (S10.190): the games each captain led as one bar, won, drawn and lost. Who led
 * fewer than five stands after the rest, without a place.
 */
@Component({
  selector: 'sfl-captains-wins',
  imports: [PlayerChipComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 24px 36px 1fr auto;
      align-items: center;
      gap: 6px 12px;
      padding: 12px 0;
      border-top: 1px solid var(--sfl-border);
    }
    li:first-child {
      border-top: 0;
    }
    .place {
      font: 700 20px var(--sfl-font-head);
      color: var(--sfl-muted);
    }
    .rate {
      font: 700 28px/1 var(--sfl-font-head);
      text-align: right;
    }
    .more {
      grid-column: 3 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px 12px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .bar {
      grid-column: 3 / -1;
      display: flex;
      gap: 2px;
      height: 10px;
    }
    .bar i {
      min-width: 4px;
      border-radius: 2px;
    }
    .w {
      background: var(--sfl-fill);
    }
    .d {
      background: var(--sfl-muted);
    }
    .l {
      background: var(--sfl-neg);
    }
    h3 {
      margin: 0 calc(-1 * var(--sfl-pad-card));
      padding: 10px var(--sfl-pad-card);
      background: var(--sfl-surface-2);
      font: 500 var(--sfl-fs-xs) var(--sfl-font-body);
      letter-spacing: 0;
      text-transform: none;
      color: var(--sfl-muted);
    }
  `,
  template: `
    @for (g of groups(); track g.title) {
      @if (g.title) {
        <h3>{{ g.title }}</h3>
      }
      <ol [attr.aria-label]="g.title || t().byWinRate">
        @for (r of g.rows; track r.id) {
          <li>
            <span class="place">{{ g.title ? '–' : r.rank }}</span>
            <sfl-avatar
              [text]="r.ini"
              [size]="36"
              [src]="r.avatar"
              [deceased]="r.deceased"
            />
            <sfl-player-chip
              [picture]="false"
              [playerId]="r.id"
              [name]="r.name"
              [bold]="true"
              [wraps]="true"
            >
              {{ t().record(r.w, r.d, r.l) }}
            </sfl-player-chip>
            <span class="rate">
              {{ percent(r.rate / 100) }}
              <span class="k-visually-hidden">{{ t().won }}</span>
            </span>
            <span
              class="bar"
              aria-hidden="true"
            >
              @for (p of parts(r); track p.kind) {
                <i
                  [class]="p.kind"
                  [style.flex-grow]="p.games"
                ></i>
              }
            </span>
            <span class="more">
              <span>
                @if (r.pm !== null) {
                  {{ t().drafts(r.first, r.second, signed(r.pm)) }}
                }
              </span>
              <sfl-form-dots
                [form]="r.form"
                [injured]="r.formInjured"
              />
            </span>
          </li>
        }
      </ol>
    }
  `,
})
export class CaptainsWinsComponent {
  readonly rows = input.required<readonly CaptainRow[]>();
  protected readonly signed = signed;
  protected readonly percent = percentText;
  protected readonly t = computed(() => CAPTAINS_TEXTS().ranking);
  protected readonly groups = computed(() =>
    [
      { title: '', rows: this.rows().filter(r => r.games >= RANKED_FROM) },
      {
        title: this.t().fewer(RANKED_FROM),
        rows: this.rows().filter(r => r.games < RANKED_FROM),
      },
    ].filter(g => g.rows.length),
  );
  protected parts(r: CaptainRow) {
    return [
      { kind: 'w', games: r.w },
      { kind: 'd', games: r.d },
      { kind: 'l', games: r.l },
    ].filter(p => p.games);
  }
}
