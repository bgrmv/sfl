import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

export type MetricTileKind = 'W' | 'D' | 'L' | 'pm' | 'wl';

/** What a tile says and what it means: the text of the tile is never the only clue. */
export const METRIC_TILES: Record<
  MetricTileKind,
  { text: string; name: string; hint: string }
> = {
  W: {
    text: 'W',
    name: 'Победа',
    hint: 'Команда игрока выиграла матч или тайм.',
  },
  D: { text: 'D', name: 'Ничья', hint: 'Счёт равный.' },
  L: { text: 'L', name: 'Поражение', hint: 'Команда игрока проиграла.' },
  pm: {
    text: '±',
    name: 'Плюс-минус',
    hint: 'Разница голов, пока игрок на поле: голы его команды минус голы соперника.',
  },
  wl: {
    text: 'W−L',
    name: 'Баланс побед',
    hint: 'Победы минус поражения: победа +1, ничья 0, поражение −1. Счёт не важен. Раньше назывался LR.',
  },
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
