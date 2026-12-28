import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { PersonNameComponent } from '@shared/ui/kit';
import { KIT_TEXTS } from '@shared/i18n/kit';
import type { GameCard } from '@entities/game';
import { GAMES_TEXTS } from '../i18n';
import { courseLadder, roomForNames } from '../model/course-ladder';

/** The width of a letter of a name and of the word under it, px, and the margins of the drawing. */
const LETTER = { name: 8.2, mark: 6.8 };
const MARGINS = 48;
/** The step from one goal to the next under which the numbers are smaller, px. */
const NARROW = 23;

/**
 * The course of a game (S10.220): a line of the score for each team, the higher one is ahead. A
 * goal is a point in the colour of the team it counts for. `named` writes the scorers, or numbers
 * with a list below where the names do not fit; without it the drawing is small, points only.
 */
@Component({
  selector: 'sfl-course-ladder',
  imports: [PersonNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .plot {
      position: relative;
      height: 90px;
      margin: 8px 6px;
    }
    .named .plot {
      height: var(--tall);
      margin: 36px 28px 30px 20px;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    /* In a draw the lines lie side by side, so both are seen */
    .line {
      position: absolute;
      inset: -1.5px 0 auto;
    }
    .line + .line {
      top: 1.5px;
    }
    path,
    line {
      fill: none;
      vector-effect: non-scaling-stroke;
    }
    line {
      stroke: var(--sfl-border);
    }
    path {
      stroke: var(--team);
      stroke-width: 3;
      stroke-linejoin: round;
    }
    .tick,
    .end,
    .half,
    .goal,
    .who {
      position: absolute;
    }
    .tick {
      right: calc(100% + 8px);
      transform: translateY(-50%);
      font-size: var(--sfl-fs-label);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-muted);
    }
    .end {
      left: calc(100% + 8px);
      transform: translateY(-50%);
      font: 700 var(--sfl-fs-h2-compact) / 1 var(--sfl-font-head);
      color: var(--team);
    }
    .half {
      inset-block: -8px;
      border-left: 1.5px solid var(--sfl-muted);
    }
    .half span {
      position: absolute;
      top: calc(100% + 2px);
      left: 0;
      transform: translateX(-50%);
      font-size: var(--sfl-fs-label);
      white-space: nowrap;
      color: var(--sfl-muted);
    }
    .goal {
      width: 10px;
      height: 10px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      background: var(--team);
      box-shadow: 0 0 0 2px var(--board);
      color: var(--ink);
      font: 600 var(--sfl-fs-label) / 1 var(--sfl-font-head);
    }
    .named .goal {
      width: 14px;
      height: 14px;
    }
    .who {
      z-index: 1;
      transform: translate(-50%, calc(-100% - 10px));
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      line-height: 1.2;
      text-align: center;
      white-space: nowrap;
      /* The line of the half-time and the grid do not go through a name */
      background: var(--board);
    }
    .who.behind {
      transform: translate(10px, 5px);
      text-align: left;
    }
    small {
      display: block;
      font-size: var(--sfl-fs-label);
      font-weight: 400;
      color: var(--sfl-muted);
    }
    .n,
    ol {
      display: none;
    }
    .many .who {
      display: none;
    }
    .many ol {
      display: block;
    }
    .many .n {
      display: grid;
      place-items: center;
      height: 100%;
    }
    .many .goal {
      width: 22px;
      height: 22px;
    }
    .many.dense .goal {
      width: 16px;
      height: 16px;
    }
    ol {
      columns: 130px;
      column-gap: 16px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--sfl-fs-sm);
    }
    li {
      display: grid;
      grid-template-columns: 22px minmax(0, 1fr);
      gap: 8px;
      align-items: start;
      padding: 3px 0;
      break-inside: avoid;
    }
    li b {
      display: grid;
      place-items: center;
      height: 22px;
      border-radius: 50%;
      background: var(--team);
      color: var(--ink);
      font: 600 var(--sfl-fs-label) / 1 var(--sfl-font-head);
    }
    p {
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
  `,
  template: `
    @if (goals().length) {
      <div
        [style.--board]="named() ? 'var(--sfl-score-bg)' : 'var(--sfl-surface)'"
        [class.named]="named()"
        [class.many]="numbered()"
        [class.dense]="dense()"
      >
        <div
          class="plot"
          role="img"
          [style.--tall.px]="ladder().height"
          [attr.aria-label]="summary()"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            @if (named()) {
              @for (t of ladder().ticks; track t.score) {
                <line
                  x1="0"
                  x2="100"
                  [attr.y1]="t.y"
                  [attr.y2]="t.y"
                />
              }
            }
          </svg>
          @for (l of ladder().lines; track $index) {
            <svg
              class="line"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                [style.--team]="game().sides[$index].color"
                [attr.d]="l"
              />
            </svg>
          }
          @if (half() !== null) {
            <div
              class="half"
              data-half-time
              [style.left.%]="half()"
            >
              @if (named()) {
                <span>{{ kit().charts.halfTime }}</span>
              }
            </div>
          }
          @if (named()) {
            @for (t of ladder().ticks; track t.score) {
              <span
                class="tick"
                [style.top.%]="t.y"
              >
                {{ t.score }}
              </span>
            }
            @for (y of ladder().ends; track $index) {
              <span
                class="end"
                [style.top.%]="y"
                [style.--team]="game().sides[$index].color"
              >
                {{ game().score[$index] }}
              </span>
            }
          }
          @for (g of goals(); track $index) {
            <span
              class="goal"
              data-goal
              [style.left.%]="g.x"
              [style.top.%]="g.y"
              [style.--team]="g.color"
              [style.--ink]="g.ink"
            >
              @if (named()) {
                <span class="n">{{ $index + 1 }}</span>
              }
            </span>
            @if (named()) {
              <span
                class="who"
                data-scorer
                [class.behind]="g.behind"
                [style.left.%]="g.x"
                [style.top.%]="g.y"
              >
                <sfl-person-name
                  [of]="g.id"
                  [text]="g.name"
                />
                @if (g.mark) {
                  &ngsp;
                  <small>{{ g.mark }}</small>
                }
              </span>
            }
          }
        </div>
        @if (named()) {
          <ol>
            @for (g of goals(); track $index) {
              <li
                [style.--team]="g.color"
                [style.--ink]="g.ink"
              >
                <b>{{ $index + 1 }}</b>
                <span>
                  <sfl-person-name
                    [of]="g.id"
                    [text]="g.name"
                  />
                  @if (g.mark) {
                    &ngsp;
                    <small>{{ g.mark }}</small>
                  }
                </span>
              </li>
            }
          </ol>
        }
      </div>
    } @else {
      <p>{{ empty() }}</p>
    }
  `,
})
export class CourseLadderComponent {
  readonly game = input.required<GameCard>();
  readonly named = input(false);
  protected readonly kit = KIT_TEXTS;
  /** The width of the drawing; null until it is measured. */
  private readonly width = signal<number | null>(null);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      // Called before the paint: the names do not blink on a phone
      const observer = new ResizeObserver(([entry]) =>
        this.width.set(entry.contentRect.width - MARGINS),
      );
      observer.observe(host);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected readonly ladder = computed(() => courseLadder(this.game().course));
  protected readonly goals = computed(() => {
    const { course, sides } = this.game();
    const { goals } = this.ladder();
    return course.map((s, i) => ({
      ...goals[i],
      id: s.id,
      name: s.name,
      mark: s.mark,
      color: sides[s.side].color,
      ink: sides[s.side].ink,
    }));
  });

  /** The narrowest drawing where the names do not touch the lines and each other, px. */
  private readonly need = computed(() =>
    roomForNames(
      this.ladder(),
      this.game().course.map(({ name, mark }) => ({
        width: Math.max(name.length * LETTER.name, mark.length * LETTER.mark),
        lines: mark ? 2 : 1,
      })),
    ),
  );
  protected readonly numbered = computed(() => {
    const width = this.width();
    return this.named() && width !== null && width < this.need();
  });
  protected readonly dense = computed(
    () => (this.width() ?? Infinity) / (this.goals().length + 1) < NARROW,
  );

  protected readonly empty = computed(() =>
    this.game().score.some(n => n > 0)
      ? GAMES_TEXTS().course.unknown
      : GAMES_TEXTS().course.none,
  );

  /** Between the last goal of the first half and the first of the second; none at the very edge. */
  protected readonly half = computed(() => {
    const { course, halfTimeAfter: after } = this.game();
    return after && after < course.length
      ? ((after + 0.5) / (course.length + 1)) * 100
      : null;
  });

  protected readonly summary = computed(() =>
    GAMES_TEXTS().course.summary(
      this.game()
        .course.map(
          s => `${s.name}${s.mark ? ` (${s.mark})` : ''} ${s.a}:${s.b}`,
        )
        .join(', '),
    ),
  );
}
