import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { METRICS, type MetricKey } from '@shared/config/metric-catalog';

export type MetricTileKind = 'W' | 'D' | 'L' | 'pm' | 'wl';

const fromCatalog = (key: MetricKey) => {
  const ru = METRICS[key].ru!;
  return { text: ru.short, name: ru.name, hint: ru.hint };
};

/** What a tile says and what it means, from the catalog of the metrics (S10.109). */
export const METRIC_TILES: Record<
  MetricTileKind,
  { text: string; name: string; hint: string }
> = {
  W: fromCatalog('won'),
  D: fromCatalog('draw'),
  L: fromCatalog('lost'),
  pm: fromCatalog('plusMinus'),
  wl: fromCatalog('balance'),
};

/**
 * A result or a metric as a tile: one outline style, the colour by meaning
 * (W green, L red, D and the metrics neutral). The name goes to a tooltip and screen readers.
 */
@Component({
  selector: 'sfl-metric-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-width: 24px;
      height: 24px;
      padding: 0 4px;
      border: 1.5px solid currentColor;
      border-radius: 2px;
      color: var(--sfl-text);
      font-family: var(--sfl-font-body);
      font-size: var(--sfl-fs-xs);
      font-weight: 800;
      letter-spacing: 0;
      line-height: 1;
      vertical-align: middle;
      white-space: nowrap;
    }
    :host(.W) {
      color: var(--sfl-pos);
    }
    :host(.D) {
      color: var(--sfl-muted);
    }
    :host(.L) {
      color: var(--sfl-neg);
    }
  `,
  template: `
    <span aria-hidden="true">{{ info().text }}</span>
    <span class="k-visually-hidden">{{ info().name }}</span>
  `,
  host: {
    '[class]': 'kind()',
    '[attr.title]': 'info().name',
  },
})
export class MetricTileComponent {
  readonly kind = input.required<MetricTileKind>();
  protected readonly info = computed(() => METRIC_TILES[this.kind()]);
}
