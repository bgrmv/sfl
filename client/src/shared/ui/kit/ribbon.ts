import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

export type RibbonState =
  | 'played'
  | 'draft'
  | 'next'
  | 'future'
  | 'missed'
  | 'skipped'
  /** Admin: saved, not finished, anyone can continue. */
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
  /** Full name of the winner for the title and the screen reader, `Team Gromov`. */
  winner?: string;
  link: string | null;
  /** The month of the Saturday, `Jan 2026`: a month is a block of the grid. */
  month?: string;
  /** Played: who won, by the order of the teams (0 is the first team, 1 the second); null is a draw. */
  side?: 0 | 1 | null;
}

const STATE_TEXT: Record<RibbonState, string> = {
  played: 'played',
  draft: 'waiting for others to confirm',
  next: 'next game',
  future: 'planned',
  missed: 'no record',
  skipped: 'skipped, no game that week',
  new: 'not finished, anyone can continue',
  confirm: 'your turn: waits for your confirmation',
};

const LEGEND: [RibbonState, string][] = [
  ['played', 'Played'],
  ['confirm', 'Your turn'],
  ['draft', 'Waits for others'],
  ['new', 'To finish'],
  ['next', 'Next game'],
  ['future', 'Planned'],
  ['missed', 'No record'],
  ['skipped', 'Skipped'],
];

/** What a small cell of the legend shows, as the real one does. */
const SAMPLE: Partial<Record<RibbonState, string>> = {
  played: '4:1',
  future: '12',
};

/**
 * "Ribbon of Saturdays": the whole season in one strip, a cell per Saturday
 * (docs/design/flip-board-and-ribbon.md). The state is always written, never colour alone.
 */
@Component({
  selector: 'sfl-season-ribbon',
  imports: [RouterLink, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .months {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 20px 24px;
    }
    h3 {
      margin: 0 0 6px;
      font: 700 14px var(--sfl-font-head);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      /* Four Saturdays in a row, a row is about a month */
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .cell {
      box-sizing: border-box;
      min-height: 68px;
      /* Room around the three lines of the next Saturday (number, SAT, icon) */
      padding: 6px 4px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      border-radius: var(--sfl-radius);
      border: 1px solid var(--sfl-border);
      font-size: 13px;
      line-height: 1.2;
      color: var(--sfl-muted);
      text-align: center;
    }
    /* No weight of its own: the colours of the states win over the reset of the button */
    :where(button.cell) {
      width: 100%;
      font: inherit;
      font-size: 13px;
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
    .ico {
      width: 22px;
      height: 22px;
    }
    .sw .ico {
      width: 18px;
      height: 18px;
    }
    .n {
      font-size: 12px;
      letter-spacing: 0.04em;
    }
    .s {
      font: 700 22px var(--sfl-font-head);
      color: var(--sfl-text);
      font-variant-numeric: tabular-nums;
    }
    /* Only the next Saturday has the word: an empty line would push the number up */
    .s:empty {
      display: none;
    }
    .played {
      background: var(--sfl-surface-2);
      border-color: transparent;
    }
    /* A played game is told by the winner: a colour band and a tint, a draw is plain */
    .played.w0,
    .played.w1 {
      border-bottom-width: 4px;
      border-bottom-style: solid;
    }
    .played.w0 {
      --win: var(--sfl-team-yellow);
    }
    .played.w1 {
      --win: var(--sfl-team-red);
    }
    .played.w0,
    .played.w1 {
      border-bottom-color: var(--win);
      background: color-mix(in srgb, var(--win) 16%, var(--sfl-surface-2));
    }
    .played.w0 .s,
    .played.w1 .s {
      color: var(--win);
    }
    .played.draw {
      background: transparent;
      border: 1px solid var(--sfl-muted);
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
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      margin: 0 0 8px;
      padding: 0;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .legend li {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    /* A small cell of the same look as the real one: the state classes style both */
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
    .sw.confirm {
      color: var(--sfl-accent);
    }
    .sw.draft,
    .sw.missed {
      color: var(--sfl-muted);
    }
    .sw.played {
      border-bottom: 4px solid var(--sfl-team-yellow);
    }
    .sw.next {
      color: var(--sfl-on-accent);
    }
    .sw.skipped {
      text-decoration: none;
      position: relative;
    }
  `,
  template: `
    <ng-template
      #ico
      let-state
    >
      <svg
        class="ico"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        @switch (state) {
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
    </ng-template>
    <ul
      class="legend"
      aria-label="What the cells look like"
    >
      @for (l of legend(); track l.state) {
        <li>
          <span
            class="sw"
            [class]="'sw ' + l.state"
            aria-hidden="true"
          >
            @if (l.sample) {
              {{ l.sample }}
            } @else {
              <ng-container
                [ngTemplateOutlet]="ico"
                [ngTemplateOutletContext]="{ $implicit: l.state }"
              />
            }
          </span>
          {{ l.text }}
        </li>
      }
    </ul>
    <div class="months">
      @for (m of months(); track m.name) {
        <section class="month">
          <h3>{{ m.name }}</h3>
          <ol [attr.aria-label]="label() + ', ' + m.name">
            @for (c of m.cells; track c.number) {
              <li>
                @if (selectable()) {
                  <button
                    type="button"
                    class="cell"
                    [class]="cls(c)"
                    [attr.aria-pressed]="selected() === c.number"
                    [attr.aria-label]="text(c)"
                    [title]="text(c)"
                    (click)="picked.emit(c.number)"
                  >
                    <span class="n">{{ c.number }}</span>
                    <span class="s">
                      {{ c.score ?? (c.state === 'next' ? 'SAT' : '') }}
                    </span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <ng-container
                        [ngTemplateOutlet]="ico"
                        [ngTemplateOutletContext]="{ $implicit: c.state }"
                      />
                    }
                  </button>
                } @else if (c.link) {
                  <a
                    class="cell"
                    [class]="cls(c)"
                    [routerLink]="c.link"
                    [attr.aria-label]="text(c)"
                    [title]="text(c)"
                  >
                    <span class="n">{{ c.number }}</span>
                    <span class="s">{{ c.score ?? '···' }}</span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <ng-container
                        [ngTemplateOutlet]="ico"
                        [ngTemplateOutletContext]="{ $implicit: c.state }"
                      />
                    }
                  </a>
                } @else {
                  <span
                    class="cell"
                    [class]="cls(c)"
                    [attr.aria-label]="text(c)"
                    [title]="text(c)"
                  >
                    <span class="n">{{ c.number }}</span>
                    <span class="s">{{ c.state === 'next' ? 'SAT' : '' }}</span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <ng-container
                        [ngTemplateOutlet]="ico"
                        [ngTemplateOutletContext]="{ $implicit: c.state }"
                      />
                    }
                  </span>
                }
              </li>
            }
          </ol>
        </section>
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
    return LEGEND.filter(([s]) => states.has(s)).map(([state, text]) => ({
      state,
      text,
      sample: SAMPLE[state] ?? '',
    }));
  });
  /** Saturdays cut by month, in the order of the season. */
  protected readonly months = computed(() => {
    const out: { name: string; cells: RibbonCell[] }[] = [];
    for (const c of this.cells()) {
      const name = c.month ?? '';
      const last = out[out.length - 1];
      if (last && last.name === name) last.cells.push(c);
      else out.push({ name, cells: [c] });
    }
    return out;
  });
  protected cls(c: RibbonCell): string {
    if (c.state !== 'played') return c.state;
    return c.side === 0
      ? 'played w0'
      : c.side === 1
        ? 'played w1'
        : 'played draw';
  }
  protected text(c: RibbonCell): string {
    return `Game ${c.number}, ${c.date}: ${
      c.score
        ? `${c.score}, ${c.mark === '=' ? 'draw' : (c.winner ?? c.mark) + ' won'}`
        : STATE_TEXT[c.state]
    }${c.state === 'draft' ? '' : ''}`;
  }
}
