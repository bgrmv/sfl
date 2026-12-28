import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PersonNameComponent } from '@shared/ui/kit';
import type { GameCard } from '@entities/game';
import { GAMES_TEXTS } from '../i18n';

/**
 * The narrowest chart of a phone and of a wide screen, px, and the width of a letter there: they
 * tell whether every name fits under its step. A name may stand 4 px out of its step on each side.
 */
const PHONE = { width: 296, letter: 6.2 };
const WIDE = { width: 620, letter: 7.2 };
const OUT = 8;

/**
 * Who was ahead after each goal and by how much (S10.181): a step per goal, up for the first
 * draft, down for the second, a dotted line at half-time. `named` writes the scorer on each step
 * in the colour of his team, also where the other team is still ahead (S10.221);
 * where the names do not fit the steps have numbers and the names stand in a list below.
 */
@Component({
  selector: 'sfl-course-chart',
  imports: [PersonNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .plot {
      position: relative;
      display: flex;
      height: 100px;
    }
    .named .plot {
      height: clamp(150px, 34cqw, 260px);
      margin: 26px 0;
    }
    .step {
      position: relative;
      flex: 1 1 0;
      min-width: 0;
    }
    .bar {
      position: absolute;
      inset-inline: 0 -0.5px;
    }
    .zero {
      position: absolute;
      inset-inline: 0;
      border-top: 2px solid var(--sfl-text);
      margin-top: -1px;
    }
    .half {
      position: absolute;
      inset-block: -8px;
      border-left: 2px dotted var(--sfl-text);
    }
    .who {
      position: absolute;
      inset-inline: -4px;
      z-index: 1;
      font: 600 var(--sfl-fs-xs) / 1.15 var(--sfl-font-head);
      text-align: center;
      white-space: nowrap;
    }
    .up {
      transform: translateY(calc(-100% - 4px));
    }
    .down {
      transform: translateY(4px);
    }
    /* The bar has the colour of the team ahead, so the scorer of the other one brings his own */
    .t,
    .n {
      padding: 1px 4px;
      border-radius: 2px;
      background: var(--plate);
    }
    li::marker {
      color: var(--team);
      font-weight: 600;
    }
    .n,
    ol {
      display: none;
    }
    .many .n,
    .many ol {
      display: revert;
    }
    .many .t {
      display: none;
    }
    @container (min-width: 640px) {
      .who {
        font-size: var(--sfl-fs-h3);
      }
      .many:not(.lots) .n,
      .many:not(.lots) ol {
        display: none;
      }
      .many:not(.lots) .t {
        display: revert;
      }
    }
    ol {
      columns: 2;
      margin: 0;
      padding-left: 24px;
      font-size: var(--sfl-fs-sm);
    }
    p {
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
  `,
  template: `
    @if (steps().length) {
      <div
        [class.named]="named()"
        [class.many]="named() && !fits(phone)"
        [class.lots]="named() && !fits(wide)"
      >
        <div
          class="plot"
          role="img"
          [attr.aria-label]="summary()"
        >
          @for (s of steps(); track $index) {
            <div
              class="step"
              data-step
            >
              <div
                class="bar"
                [style.top.%]="s.top"
                [style.height.%]="s.height"
                [style.background]="s.fill"
              ></div>
              @if (named()) {
                <span
                  class="who"
                  [class.up]="s.up"
                  [class.down]="!s.up"
                  [style.top.%]="s.edge"
                  [style.color]="s.ink"
                  [style.--plate]="s.plate"
                >
                  <span class="t">
                    <sfl-person-name
                      [of]="s.id"
                      [text]="s.name"
                    />
                  </span>
                  &ngsp;
                  <span class="n">{{ $index + 1 }}</span>
                </span>
              }
            </div>
          }
          <div
            class="zero"
            [style.top.%]="zero()"
          ></div>
          @if (half() !== null) {
            <div
              class="half"
              [style.left.%]="half()"
            ></div>
          }
        </div>
        @if (named()) {
          <ol>
            @for (s of steps(); track $index) {
              <li [style.--team]="s.team">
                <sfl-person-name
                  [of]="s.id"
                  [text]="s.name"
                />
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
export class CourseChartComponent {
  readonly game = input.required<GameCard>();
  readonly named = input(false);
  protected readonly phone = PHONE;
  protected readonly wide = WIDE;
  protected fits({ width, letter }: typeof PHONE): boolean {
    const { course } = this.game();
    const longest = Math.max(...course.map(s => s.name.length));
    return longest * letter <= width / course.length + OUT;
  }

  protected readonly empty = computed(() =>
    this.game().score.some(n => n > 0)
      ? GAMES_TEXTS().course.unknown
      : GAMES_TEXTS().course.none,
  );

  private readonly range = computed(() => {
    const leads = this.game().course.map(s => s.lead);
    return { max: Math.max(1, ...leads), min: Math.min(-1, ...leads) };
  });
  private y(lead: number): number {
    const { max, min } = this.range();
    return ((max - lead) / (max - min)) * 100;
  }
  protected readonly zero = computed(() => this.y(0));

  protected readonly steps = computed(() => {
    const { course, sides } = this.game();
    const zero = this.zero();
    return course.map((s, i) => {
      const edge = this.y(s.lead);
      const before = course[i - 1]?.lead ?? 0;
      // A goal that cut the lead: the bar next to it is taller, so the name goes inside its own
      const inside = s.lead * before > 0 && Math.abs(s.lead) < Math.abs(before);
      const above = s.lead > 0 || (s.lead === 0 && s.side === 0);
      return {
        id: s.id,
        name: s.name,
        edge,
        top: Math.min(edge, zero),
        height: Math.abs(edge - zero),
        fill: sides[s.lead > 0 ? 0 : 1].color,
        up: inside ? !above : above,
        team: sides[s.side].color,
        ink: inside ? sides[s.side].ink : sides[s.side].color,
        plate: inside ? sides[s.side].color : null,
      };
    });
  });

  /** The line of the half-time in percent of the width; none at the very edge. */
  protected readonly half = computed(() => {
    const { course, halfTimeAfter: after } = this.game();
    return after && after < course.length
      ? (after / course.length) * 100
      : null;
  });

  protected readonly summary = computed(() =>
    GAMES_TEXTS().course.summary(
      this.game()
        .course.map(s => `${s.name} ${s.a}:${s.b}`)
        .join(', '),
    ),
  );
}
