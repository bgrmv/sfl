import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { PageLinkPipe } from './feature';
import { RibbonIconComponent, RibbonLegendComponent } from './ribbon-mark';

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
  /** The player id of the captain of the winners; none in a draw or when he is not recorded. */
  captain?: string;
  link: string | null;
  /** Query parameters of the link, `{ date: '2026-01-24' }`. */
  query?: Readonly<Record<string, string>>;
  /** The month of the Saturday, `Jan 2026`: a month is a block of the grid. */
  month?: string;
  /** Played: who won, by the order of the teams (0 is the first team, 1 the second); null is a draw. */
  side?: 0 | 1 | null;
}

/**
 * "Ribbon of Saturdays": the whole season in one strip, a cell per Saturday
 * (docs/design/flip-board-and-ribbon.md). The state is always written, never colour alone.
 */
@Component({
  selector: 'sfl-season-ribbon',
  imports: [
    PageLinkPipe,
    RouterLink,
    RibbonIconComponent,
    RibbonLegendComponent,
  ],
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
    .name {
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
  `,
  template: `
    <sfl-ribbon-legend [states]="states()" />
    <div class="months">
      @for (m of months(); track m.name) {
        <section class="month">
          <h2 class="name">{{ m.name }}</h2>
          <ol [attr.aria-label]="(label() || t().ribbon.label) + ', ' + m.name">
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
                      {{
                        c.score ??
                          (c.state === 'next' ? t().ribbon.saturday : '')
                      }}
                    </span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <sfl-ribbon-icon [state]="c.state" />
                    }
                  </button>
                } @else if (c.link) {
                  <a
                    class="cell"
                    [class]="cls(c)"
                    [routerLink]="c.link | sflPage"
                    [queryParams]="c.query ?? null"
                    [attr.aria-label]="text(c)"
                    [title]="text(c)"
                  >
                    <span class="n">{{ c.number }}</span>
                    <span class="s">{{ c.score ?? '···' }}</span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <sfl-ribbon-icon [state]="c.state" />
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
                    <span class="s">
                      {{ c.state === 'next' ? t().ribbon.saturday : '' }}
                    </span>
                    @if (c.state === 'played') {
                      <span>{{ c.mark }}</span>
                    } @else {
                      <sfl-ribbon-icon [state]="c.state" />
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
  /** Other words than «Saturdays of the season». */
  readonly label = input('');
  protected readonly t = KIT_TEXTS;
  /** The cells are buttons that pick a Saturday instead of links. */
  readonly selectable = input(false);
  readonly selected = input<number | null>(null);
  readonly picked = output<number>();
  /** Only the states the season has. */
  protected readonly states = computed(() => this.cells().map(c => c.state));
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
        : 'played draw'; /* i18n-same: classes */
  }
  protected text(c: RibbonCell): string {
    const { ribbon } = KIT_TEXTS();
    const state = c.score
      ? `${c.score}, ${c.mark === '=' ? ribbon.draw : ribbon.won(c.winner ?? c.mark)}`
      : ribbon.states[c.state];
    return `${LEAGUE_TEXTS().game(c.number)}, ${c.date}: ${state}`;
  }
}
