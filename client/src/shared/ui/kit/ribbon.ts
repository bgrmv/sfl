import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

export type RibbonState =
  | 'played'
  | 'draft'
  | 'next'
  | 'future'
  | 'missed'
  | 'skipped'
  /** Admin: saved, being filled. */
  | 'new'
  /** Admin: a draft that waits for the confirmation of the signed-in person. */
  | 'confirm';

export interface RibbonCell {
  number: number;
  /** Short date, for the title and the screen reader. */
  date: string;
  state: RibbonState;
  /** `4:1` of a played game. */
  score: string | null;
  /** Short name of the winner, `=` for a draw. */
  mark: string;
  link: string | null;
}

const STATE_TEXT: Record<RibbonState, string> = {
  played: 'played',
  draft: 'draft, not published',
  next: 'next game',
  future: 'planned',
  missed: 'no record',
  skipped: 'skipped, no game that week',
  new: 'being filled',
  confirm: 'draft, waits for your confirmation',
};

const LEGEND: [RibbonState, string][] = [
  ['played', 'Score and winner: played'],
  ['confirm', 'Running border: waits for your confirmation'],
  ['draft', 'Dashed accent: draft'],
  ['new', 'Stripes: being filled'],
  ['next', 'Accent: next game'],
  ['future', 'Dashed: planned'],
  ['missed', 'Dim: no record'],
  ['skipped', 'Struck through: skipped week'],
];

/**
 * "Ribbon of Saturdays": the whole season in one strip, a cell per Saturday
 * (docs/design/flip-board-and-ribbon.md). The state is always written, never colour alone.
 */
@Component({
  selector: 'sfl-season-ribbon',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
      gap: 4px;
    }
    .cell {
      min-height: 52px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      border-radius: var(--sfl-radius);
      border: 1px solid var(--sfl-border);
      font-size: 11px;
      line-height: 1.15;
      color: var(--sfl-muted);
      text-align: center;
    }
    /* No weight of its own: the colours of the states win over the reset of the button */
    :where(button.cell) {
      width: 100%;
      font: inherit;
      font-size: 11px;
      background: transparent;
      cursor: pointer;
    }
    button.cell[aria-pressed='true'] {
      outline: 2px solid var(--sfl-text);
      outline-offset: 1px;
    }
    a.cell:hover,
    button.cell:hover {
      border-color: var(--sfl-accent);
      text-decoration: none;
    }
    .n {
      font-size: 10px;
      letter-spacing: 0.04em;
    }
    .s {
      font: 700 14px var(--sfl-font-head);
      color: var(--sfl-text);
      font-variant-numeric: tabular-nums;
    }
    .played {
      background: var(--sfl-surface-2);
      border-color: transparent;
    }
    .draft {
      border-style: dashed;
      border-color: var(--sfl-accent);
    }
    .next {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .next .s {
      color: var(--sfl-on-accent);
    }
    .future {
      border-style: dashed;
    }
    .missed {
      opacity: 0.6;
    }
    .skipped {
      opacity: 0.6;
      text-decoration: line-through;
    }
    /* Being filled: stripes move like a progress bar */
    .new {
      border-color: var(--sfl-accent);
      background: repeating-linear-gradient(
        -45deg,
        color-mix(in srgb, var(--sfl-accent) 18%, transparent) 0 6px,
        transparent 6px 12px
      );
      background-size: 34px 34px;
      animation: sfl-fill 1.2s linear infinite;
    }
    @keyframes sfl-fill {
      to {
        background-position: 34px 0;
      }
    }
    /* Waits for the reader: a bright piece of the border runs around (as sfl-card) */
    .confirm {
      border: 2px solid transparent;
      background:
        linear-gradient(var(--sfl-bg), var(--sfl-bg)) padding-box,
        conic-gradient(
            from var(--sfl-run-angle),
            var(--sfl-accent),
            transparent 25%,
            transparent 75%,
            var(--sfl-accent)
          )
          border-box,
        linear-gradient(var(--sfl-border), var(--sfl-border)) border-box;
      color: var(--sfl-accent);
      animation: sfl-ribbon-run 3s linear infinite;
    }
    @property --sfl-run-angle {
      syntax: '<angle>';
      inherits: false;
      initial-value: 0deg;
    }
    @keyframes sfl-ribbon-run {
      to {
        --sfl-run-angle: 360deg;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .new,
      .confirm {
        animation: none;
      }
      .confirm {
        background: transparent;
        border: 2px dashed var(--sfl-accent);
      }
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin-top: 8px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
  `,
  template: `
    <ol [attr.aria-label]="label()">
      @for (c of cells(); track c.number) {
        <li>
          @if (selectable()) {
            <button
              type="button"
              class="cell"
              [class]="c.state"
              [attr.aria-pressed]="selected() === c.number"
              [attr.aria-label]="text(c)"
              [title]="text(c)"
              (click)="picked.emit(c.number)"
            >
              <span class="n">{{ c.number }}</span>
              <span class="s">
                {{ c.score ?? (c.state === 'next' ? 'SAT' : '') }}
              </span>
              <span>{{ c.mark }}</span>
            </button>
          } @else if (c.link) {
            <a
              class="cell"
              [class]="c.state"
              [routerLink]="c.link"
              [attr.aria-label]="text(c)"
              [title]="text(c)"
            >
              <span class="n">{{ c.number }}</span>
              <span class="s">{{ c.score ?? '···' }}</span>
              <span>{{ c.mark }}</span>
            </a>
          } @else {
            <span
              class="cell"
              [class]="c.state"
              [attr.aria-label]="text(c)"
              [title]="text(c)"
            >
              <span class="n">{{ c.number }}</span>
              <span class="s">{{ c.state === 'next' ? 'SAT' : '' }}</span>
              <span>{{ c.mark }}</span>
            </span>
          }
        </li>
      }
    </ol>
    <div class="legend">
      @for (l of legend(); track l) {
        <span>{{ l }}</span>
      }
    </div>
  `,
})
export class SeasonRibbonComponent {
  readonly cells = input.required<readonly RibbonCell[]>();
  readonly label = input('Saturdays of the season');
  /** The cells are buttons that pick a Saturday instead of links. */
  readonly selectable = input(false);
  readonly selected = input<number | null>(null);
  readonly picked = output<number>();
  /** Only the states the season has. */
  protected readonly legend = computed(() => {
    const states = new Set(this.cells().map(c => c.state));
    return LEGEND.filter(([s]) => states.has(s)).map(([, text]) => text);
  });
  protected text(c: RibbonCell): string {
    return `Game ${c.number}, ${c.date}: ${
      c.score
        ? `${c.score}, ${c.mark === '=' ? 'draw' : c.mark + ' won'}`
        : STATE_TEXT[c.state]
    }${c.state === 'draft' ? ' (draft)' : ''}`;
  }
}
