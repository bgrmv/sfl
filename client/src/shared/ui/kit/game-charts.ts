import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { PeopleTextComponent, type NamedPerson } from './people-text';
import { TeamNameComponent } from './team-name';
import { KIT_TEXTS } from '@shared/i18n/kit';

/** The names of two teams with their colours: the key of a chart of a game. */
@Component({
  selector: 'sfl-team-key',
  imports: [TeamNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin-bottom: 10px;
      font-size: var(--sfl-fs-label);
    }
    .key::before {
      content: '';
      display: inline-block;
      width: 12px;
      height: 4px;
      margin-right: 6px;
      vertical-align: middle;
      border-radius: 2px;
      background: var(--team);
    }
  `,
  template: `
    <span
      class="key"
      [style.--team]="aColor()"
    >
      <sfl-team-name
        [name]="aName()"
        [person]="aPerson()"
      />
    </span>
    <span
      class="key"
      [style.--team]="bColor()"
    >
      <sfl-team-name
        [name]="bName()"
        [person]="bPerson()"
      />
    </span>
  `,
})
export class TeamKeyComponent {
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  /** The captains, for the hints at their names. */
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
}

export interface ScoreStep {
  readonly a: number;
  readonly b: number;
  /** Who scored, for the line under the chart. */
  readonly text: string;
  /** The people of `text`. */
  readonly people?: readonly NamedPerson[];
}

const WIDTH = 600;
const HEIGHT = 160;

/**
 * The course of the score (S10.150): a step line of each team, one step to the right a goal.
 * Minutes are not recorded, so the axis is the order of the goals. In a draw the lines lie on
 * each other: the first is wider, so both are seen. Between the lines lies the colour of the team
 * that leads (S10.182).
 */
@Component({
  selector: 'sfl-score-steps',
  imports: [PeopleTextComponent, TeamKeyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .plot {
      position: relative;
      margin: 18px 0 0 24px;
      touch-action: pan-y;
    }
    svg {
      display: block;
      width: 100%;
      height: 160px;
      overflow: visible;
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
      stroke-width: 2;
      stroke-linejoin: round;
    }
    rect {
      fill: var(--team);
      opacity: 0.22;
    }
    path.under {
      stroke-width: 5;
    }
    .tick {
      position: absolute;
      right: calc(100% + 8px);
      transform: translateY(-50%);
      font-size: var(--sfl-fs-label);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-muted);
    }
    .half,
    .cross {
      position: absolute;
      top: 0;
      bottom: 0;
      pointer-events: none;
    }
    .half {
      border-left: 1.5px dashed var(--sfl-muted);
    }
    .half span {
      position: absolute;
      bottom: 100%;
      left: 0;
      transform: translateX(-50%);
      font-size: var(--sfl-fs-label);
      white-space: nowrap;
      color: var(--sfl-muted);
    }
    .cross {
      width: 1px;
      background: var(--sfl-text);
    }
    .foot {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 8px 0 0 24px;
      min-height: 20px;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    .foot b {
      color: var(--sfl-text);
    }
  `,
  template: `
    <sfl-team-key
      [aName]="aName()"
      [bName]="bName()"
      [aPerson]="aPerson()"
      [bPerson]="bPerson()"
      [aColor]="aColor()"
      [bColor]="bColor()"
    />
    <div
      class="plot"
      (pointermove)="point($event)"
      (pointerdown)="point($event)"
      (pointerleave)="active.set(null)"
    >
      <svg
        role="img"
        preserveAspectRatio="none"
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        [attr.aria-label]="summary()"
      >
        @for (t of ticks(); track t) {
          <line
            x1="0"
            [attr.x2]="width"
            [attr.y1]="y(t)"
            [attr.y2]="y(t)"
          />
        }
        @for (l of leads(); track $index) {
          <rect
            [style.--team]="l.color"
            [attr.x]="l.x"
            [attr.y]="l.y"
            [attr.width]="l.width"
            [attr.height]="l.height"
          />
        }
        <path
          class="under"
          [style.--team]="aColor()"
          [attr.d]="path('a')"
        />
        <path
          [style.--team]="bColor()"
          [attr.d]="path('b')"
        />
      </svg>
      @for (t of ticks(); track t) {
        <span
          class="tick"
          aria-hidden="true"
          [style.top.%]="(y(t) / height) * 100"
        >
          {{ t }}
        </span>
      }
      @if (breakAfter() !== null) {
        <span
          class="half"
          aria-hidden="true"
          data-half-time
          [style.left.%]="percent(breakAfter()! + 0.5)"
        >
          <span>{{ t().charts.halfTime }}</span>
        </span>
      }
      @if (active(); as n) {
        <span
          class="cross"
          [style.left.%]="percent(n)"
        ></span>
      }
    </div>
    <div
      class="foot"
      aria-hidden="true"
    >
      @if (shown(); as s) {
        <span>
          <sfl-people-text
            [text]="s.text"
            [people]="s.people ?? []"
          />
        </span>
        <b class="k-num">{{ s.a }} : {{ s.b }}</b>
      } @else {
        <span>{{ t().charts.start }}</span>
        <span>{{ t().charts.inOrder }}</span>
        <span>{{ t().charts.end }}</span>
      }
    </div>
  `,
})
export class ScoreStepsComponent {
  protected readonly t = KIT_TEXTS;
  readonly steps = input.required<readonly ScoreStep[]>();
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  /** The captains, for the hints at their names. */
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
  /** How many goals were scored before the half-time, when it is known. */
  readonly breakAfter = input<number | null>(null);

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  /** The number of the goal under the pointer, from 1. */
  protected readonly active = signal<number | null>(null);
  protected readonly shown = computed(() => {
    const n = this.active();
    return n ? this.steps()[n - 1] : null;
  });
  private readonly top = computed(() =>
    Math.max(1, ...this.steps().flatMap(s => [s.a, s.b])),
  );
  protected readonly ticks = computed(() => {
    const step = Math.ceil(this.top() / 4);
    return Array.from(
      { length: Math.floor(this.top() / step) + 1 },
      (_, i) => i * step,
    );
  });
  protected readonly summary = computed(() => {
    const { charts } = KIT_TEXTS();
    const scores = this.steps().map(s => `${s.a} : ${s.b}`);
    const half = this.breakAfter();
    if (half !== null) scores.splice(half, 0, charts.halfTime);
    return charts.course(this.aName(), this.bName(), scores.join(', '));
  });

  /** Who leads after each goal: the field between the two lines, till the next goal or the end. */
  protected readonly leads = computed(() => {
    const steps = this.steps();
    const x = (n: number) => (this.percent(n) * WIDTH) / 100;
    return steps
      .map((s, i) => ({
        color: s.a > s.b ? this.aColor() : this.bColor(),
        x: x(i + 1),
        y: this.y(Math.max(s.a, s.b)),
        width: x(i + 2) - x(i + 1),
        height: Math.abs(this.y(s.a) - this.y(s.b)),
      }))
      .filter(l => l.height > 0);
  });

  protected y(score: number) {
    return HEIGHT - (score / this.top()) * HEIGHT;
  }

  /** The place of the n-th goal; the start and the end of the game take a part of their own. */
  protected percent(n: number) {
    return (n / (this.steps().length + 1)) * 100;
  }

  protected path(team: 'a' | 'b') {
    const round = (v: number) => Number(v.toFixed(1));
    return (
      `M0 ${HEIGHT}` +
      this.steps()
        .map(
          (s, i) =>
            `H${round((this.percent(i + 1) * WIDTH) / 100)}V${round(this.y(s[team]))}`,
        )
        .join('') +
      `H${WIDTH}`
    );
  }

  protected point(event: PointerEvent) {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const count = this.steps().length;
    if (!box.width || !count) return;
    const n = Math.round(
      ((event.clientX - box.left) / box.width) * (count + 1),
    );
    this.active.set(Math.min(count, Math.max(1, n)));
  }
}

export interface PairedBar {
  readonly label: string;
  readonly a: number;
  readonly b: number;
}

/** Counts of two teams side by side by category, on one scale (S10.150). */
@Component({
  selector: 'sfl-paired-bars',
  imports: [TeamKeyComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .rows {
      display: grid;
      gap: 14px;
    }
    .row {
      display: grid;
      grid-template-columns: 80px 1fr;
      align-items: center;
      gap: 12px;
      font-size: var(--sfl-fs-sm);
    }
    .pair {
      display: grid;
      gap: 2px;
      border-left: 1px solid var(--sfl-border);
    }
    .line {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-right: 24px;
      font-size: var(--sfl-fs-label);
      line-height: 16px;
    }
    .bar {
      flex: none;
      height: 14px;
      border-radius: 0 4px 4px 0;
      background: var(--team);
    }
  `,
  template: `
    <sfl-team-key
      [aName]="aName()"
      [bName]="bName()"
      [aPerson]="aPerson()"
      [bPerson]="bPerson()"
      [aColor]="aColor()"
      [bColor]="bColor()"
    />
    <div
      class="rows"
      role="img"
      [attr.aria-label]="summary()"
    >
      @for (r of rows(); track r.label) {
        <div class="row">
          <span>{{ r.label }}</span>
          <div class="pair">
            <div class="line">
              <span
                class="bar"
                [style.--team]="aColor()"
                [style.width.%]="(r.a / max()) * 100"
              ></span>
              <span class="k-num">{{ r.a }}</span>
            </div>
            <div class="line">
              <span
                class="bar"
                [style.--team]="bColor()"
                [style.width.%]="(r.b / max()) * 100"
              ></span>
              <span class="k-num">{{ r.b }}</span>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class PairedBarsComponent {
  readonly rows = input.required<readonly PairedBar[]>();
  readonly label = input.required<string>();
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  /** The captains, for the hints at their names. */
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
  protected readonly max = computed(() =>
    Math.max(1, ...this.rows().flatMap(r => [r.a, r.b])),
  );
  protected readonly summary = computed(() => {
    const { and } = KIT_TEXTS().charts;
    const rows = this.rows().map(r => `${r.label} ${and(r.a, r.b)}`);
    return `${this.label()}, ${and(this.aName(), this.bName())}: ${rows.join(', ')}`;
  });
}
