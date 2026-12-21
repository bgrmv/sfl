import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { RibbonState } from './ribbon';

/** The words of a state in the legend, in its order. */
export const RIBBON_LEGEND: readonly (readonly [RibbonState, string])[] = [
  ['played', 'Played'],
  ['confirm', 'Your turn'],
  ['draft', 'Waits for others'],
  ['new', 'To finish'],
  ['next', 'Next game'],
  ['future', 'Planned'],
  ['missed', 'No record'],
  ['skipped', 'Skipped'],
];

/** The short name of a state: `Your turn`. */
export const ribbonLabel = (state: RibbonState): string =>
  RIBBON_LEGEND.find(([s]) => s === state)?.[1] ?? state;

/** What a small cell of the legend shows, as the real one does. */
const SAMPLE: Partial<Record<RibbonState, string>> = {
  played: '4:1',
  future: '12',
};

/** The symbol of a state of a Saturday; a played one has none, its score tells it. */
@Component({
  selector: 'sfl-ribbon-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:inline-flex' },
  template: `
    <svg
      class="ico"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      [attr.width]="size()"
      [attr.height]="size()"
    >
      @switch (state()) {
        @case ('confirm') {
          <circle
            cx="12"
            cy="12"
            r="9"
          />
          <path d="M8 12.5l3 3 5-6" />
        }
        @case ('draft') {
          <path d="M7 4h10M7 20h10M8 4v3l4 5-4 5v3M16 4v3l-4 5 4 5v3" />
        }
        @case ('new') {
          <path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" />
        }
        @case ('next') {
          <path d="M6 21V4M6 5h11l-2 4 2 4H6" />
        }
        @case ('missed') {
          <circle
            cx="12"
            cy="12"
            r="8"
          />
        }
        @case ('skipped') {
          <circle
            cx="12"
            cy="12"
            r="9"
          />
          <path d="M6 6l12 12" />
        }
      }
    </svg>
  `,
})
export class RibbonIconComponent {
  readonly state = input.required<RibbonState>();
  readonly size = input(22);
}

/**
 * A state as a small cell of the ribbon and its words: the legend, the status of a row of a
 * table and of a card (S10.120). The look is the same everywhere, never colour alone.
 */
@Component({
  selector: 'sfl-ribbon-mark',
  imports: [RibbonIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .sw {
      flex: none;
      box-sizing: border-box;
      min-width: 52px;
      height: 30px;
      padding: 0 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--sfl-radius);
      font: 700 11px var(--sfl-font-head);
      color: var(--sfl-text);
    }
    /* No weight of its own: the border of a state (dashed, running) wins */
    :where(.sw) {
      border: 1px solid var(--sfl-border);
    }
    .played {
      background: color-mix(
        in srgb,
        var(--sfl-team-yellow) 16%,
        var(--sfl-surface-2)
      );
      border-bottom: 4px solid var(--sfl-team-yellow);
    }
    .draft {
      border-style: dashed;
      border-color: var(--sfl-accent);
      background: color-mix(in srgb, var(--sfl-accent) 10%, transparent);
      color: var(--sfl-muted);
    }
    .next {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .future {
      border-style: dashed;
    }
    .missed {
      opacity: 0.6;
      color: var(--sfl-muted);
    }
    .skipped {
      opacity: 0.6;
    }
    .new {
      border-color: var(--sfl-accent);
      background: repeating-linear-gradient(
        -45deg,
        color-mix(in srgb, var(--sfl-accent) 18%, transparent) 0 6px,
        transparent 6px 12px
      );
    }
    .confirm {
      border: 2px solid var(--sfl-accent);
      color: var(--sfl-accent);
    }
  `,
  template: `
    <span
      [class]="'sw ' + state()"
      aria-hidden="true"
    >
      @if (sample()) {
        {{ sample() }}
      } @else {
        <sfl-ribbon-icon
          [state]="state()"
          [size]="18"
        />
      }
    </span>
    {{ label() || name() }}
  `,
})
export class RibbonMarkComponent {
  readonly state = input.required<RibbonState>();
  /** Other words than the name of the legend. */
  readonly label = input('');
  /** What the cell shows instead of the icon: a score; by default that of the legend. */
  readonly text = input<string | null>(null);
  protected readonly name = computed(() => ribbonLabel(this.state()));
  protected readonly sample = computed(
    () => this.text() ?? SAMPLE[this.state()] ?? '',
  );
}

/** The legend of the states, in the order of the ribbon: only the states given. */
@Component({
  selector: 'sfl-ribbon-legend',
  imports: [RibbonMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .legend {
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      margin: 0 0 8px;
      padding: 0;
    }
  `,
  template: `
    <ul
      class="legend"
      [attr.aria-label]="label()"
    >
      @for (s of shown(); track s) {
        <li><sfl-ribbon-mark [state]="s" /></li>
      }
    </ul>
  `,
})
export class RibbonLegendComponent {
  readonly states = input.required<Iterable<RibbonState>>();
  readonly label = input('What the cells look like');
  protected readonly shown = computed(() => {
    const has = new Set(this.states());
    return RIBBON_LEGEND.map(([s]) => s).filter(s => has.has(s));
  });
}
