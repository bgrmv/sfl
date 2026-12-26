import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { MetricKey } from '@shared/config/metric-catalog';
import { KIT } from '@shared/ui/kit';

export interface Fact {
  label: string;
  note?: string;
  value: string | number;
  metric?: MetricKey;
}

/** Quiet lines under the summary (S10.192): what it is, a word about it and the number. */
@Component({
  selector: 'sfl-player-facts',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    dl {
      margin: 0;
    }
    div {
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 9px 0;
      border-top: 1px solid var(--sfl-border);
    }
    dt small {
      margin-left: 6px;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    dd {
      margin: 0 0 0 auto;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  `,
  template: `
    <dl>
      @for (f of facts(); track f.label) {
        <div>
          <dt>
            {{ f.label }}
            @if (f.metric) {
              <sfl-metric-hint [metric]="f.metric" />
            }
            @if (f.note) {
              <small>{{ f.note }}</small>
            }
          </dt>
          <dd>{{ f.value }}</dd>
        </div>
      }
    </dl>
  `,
})
export class PlayerFactsComponent {
  readonly facts = input.required<readonly Fact[]>();
}
