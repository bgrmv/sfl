import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A wave of the sea across the pitch (viewBox 200×100), as on the line-up map of the design. */
const wave = (y: number, amp: number) =>
  `M0,${y} C25,${y - amp} 50,${y + amp} 75,${y} S125,${y + amp} 150,${y} S175,${y - amp} 200,${y}`;

/**
 * The beach pitch in Jūrmala as a background (S10.129, design: `docs/design/canvas/PitchMarks.dc.html`):
 * sea waves in the north, a dune in the south. Decoration only, laid under the cells that carry
 * the meaning. `seaAt="bottom"` turns it over: the dune on top, the waves below.
 */
@Component({
  selector: 'sfl-beach-pitch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-sea]': 'seaAt()',
  },
  styles: `
    :host {
      position: relative;
      display: block;
      pointer-events: none;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      overflow: hidden;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    :host([data-sea='bottom']) svg {
      transform: scaleY(-1);
    }
    .sea {
      fill: none;
      stroke: var(--sfl-side-sea);
      stroke-width: 2;
      stroke-linecap: round;
    }
    .dune {
      fill: none;
      stroke: var(--sfl-side-dune);
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .dune.filled {
      fill: color-mix(in srgb, var(--sfl-side-dune) 12%, transparent);
    }
  `,
  template: `
    <svg
      aria-hidden="true"
      viewBox="0 0 200 100"
      preserveAspectRatio="none"
    >
      @for (s of sea; track s.d) {
        <path
          class="sea"
          data-sea
          vector-effect="non-scaling-stroke"
          [attr.d]="s.d"
          [attr.opacity]="s.opacity"
        />
      }
      <path
        class="dune filled"
        data-dune
        vector-effect="non-scaling-stroke"
        d="M0,100 L0,91 C18,82 38,82 58,89 S100,98 130,87 S178,80 200,89 L200,100 Z"
      />
      <path
        class="dune"
        data-dune
        vector-effect="non-scaling-stroke"
        opacity="0.55"
        d="M0,96 C28,89 58,93 92,97.5 S152,91 200,95"
      />
    </svg>
  `,
})
export class BeachPitchComponent {
  readonly seaAt = input<'top' | 'bottom'>('top');
  protected readonly sea = [
    { d: wave(4, 2.5), opacity: 1 },
    { d: wave(9, 2.5), opacity: 0.65 },
    { d: wave(14, 2.5), opacity: 0.35 },
  ];
}
