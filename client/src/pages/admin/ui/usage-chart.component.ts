import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { DISK_SAFE_SHARE } from '@sfl/domain';
import { dateTimeText } from '@shared/lib/dates';

export interface UsagePoint {
  readonly at: string;
  /** A value of each line, in the order of `lines`. */
  readonly values: readonly number[];
}

const WIDTH = 600;
const HEIGHT = 120;
const MINUTE = 60_000;

const KB = 1024;
const rate = (bytes: number) =>
  bytes >= KB * KB
    ? `${(bytes / KB / KB).toFixed(1)} MB/s`
    : `${Math.round(bytes / KB)} KB/s`;

/**
 * The load of the machine over time (S9.3): one or two lines on one axis, shares (0..100 %) or
 * bytes a second. A gap in the samples is a gap in the line.
 */
@Component({
  selector: 'sfl-usage-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .plot {
      position: relative;
      margin-right: 64px;
      touch-action: pan-y;
    }
    svg {
      display: block;
      width: 100%;
      height: 120px;
      overflow: visible;
    }
    path,
    line {
      fill: none;
      vector-effect: non-scaling-stroke;
    }
    .grid {
      stroke: var(--sfl-border);
    }
    .full {
      stroke: var(--sfl-muted);
      stroke-dasharray: 4 4;
    }
    .second {
      --line: var(--sfl-pos);
    }
    .value {
      stroke: var(--line, var(--sfl-accent));
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .tick {
      position: absolute;
      left: calc(100% + 6px);
      transform: translateY(-50%);
      font-size: 11px;
      color: var(--sfl-muted);
    }
    .cross {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 1px;
      background: var(--sfl-muted);
      pointer-events: none;
    }
    .dot {
      position: absolute;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--line, var(--sfl-accent));
      box-shadow: 0 0 0 2px var(--sfl-surface);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .foot {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin: 6px 64px 0 0;
      min-height: 18px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .legend {
      display: flex;
      gap: 16px;
      margin-bottom: 8px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .legend span::before {
      content: '';
      display: inline-block;
      width: 12px;
      height: 2px;
      margin-right: 6px;
      vertical-align: middle;
      background: var(--line, var(--sfl-accent));
    }
  `,
  template: `
    @if (lines().length > 1) {
      <div class="legend">
        @for (l of lines(); track l; let i = $index) {
          <span [class.second]="i === 1">{{ l }}</span>
        }
      </div>
    }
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
            [class]="percent() && t === full ? 'full' : 'grid'"
            [attr.x2]="width"
            [attr.y1]="y(t)"
            [attr.y2]="y(t)"
          />
        }
        @for (p of paths(); track $index) {
          <path
            class="value"
            [class.second]="$index === 1"
            [attr.d]="p"
          />
        }
      </svg>
      @for (t of ticks(); track t) {
        <span
          class="tick"
          aria-hidden="true"
          [style.top.%]="100 - share(t)"
        >
          {{ text(t) }}
        </span>
      }
      @if (shown(); as s) {
        <span
          class="cross"
          [style.left.%]="s.x"
        ></span>
        @for (v of s.values; track $index) {
          <span
            class="dot"
            [class.second]="$index === 1"
            [style.left.%]="s.x"
            [style.top.%]="100 - share(v)"
          ></span>
        }
      }
    </div>
    <div
      class="foot"
      aria-hidden="true"
    >
      @if (shown(); as s) {
        <span>{{ s.when }}</span>
        <b class="k-num">{{ s.text }}</b>
      } @else {
        <span>{{ ends().from }}</span>
        <span>{{ ends().to }}</span>
      }
    </div>
  `,
})
export class UsageChartComponent {
  readonly points = input.required<readonly UsagePoint[]>();
  readonly label = input.required<string>();
  /** The names of the lines, two at most. */
  readonly lines = input<readonly string[]>([]);
  /** Shares of 100; otherwise bytes a second on an axis up to the highest value. */
  readonly percent = input(true);
  /** The minutes between two points; more than two steps apart is a gap. */
  readonly step = input.required<number>();

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly full = DISK_SAFE_SHARE * 100;
  private readonly top = computed(() =>
    this.percent()
      ? 100
      : Math.max(KB, ...this.points().flatMap(p => p.values)),
  );
  protected readonly ticks = computed(() =>
    this.percent() ? [0, 40, this.full] : [0, this.top() / 2, this.top()],
  );
  protected readonly active = signal<number | null>(null);

  private readonly marks = computed(() => {
    const times = this.points().map(p => Date.parse(p.at));
    const from = times[0] ?? 0;
    const span = (times.at(-1) ?? 0) - from;
    return this.points().map((p, i) => ({
      values: p.values,
      time: times[i],
      // A single point stands at the right end: it is now
      x: span ? ((times[i] - from) / span) * 100 : 100,
    }));
  });

  protected readonly paths = computed(() =>
    (this.points()[0]?.values ?? []).map((_, line) => this.path(line)),
  );

  private path(line: number): string {
    const gap = this.step() * 2 * MINUTE;
    const marks = this.marks();
    return marks
      .map((m, i) => {
        const starts = !i || m.time - marks[i - 1].time > gap;
        const x = ((m.x / 100) * WIDTH).toFixed(1);
        const y = this.y(m.values[line]).toFixed(1);
        // A line to itself: a lonely point is seen as a dot
        return starts ? `M${x} ${y}L${x} ${y}` : `L${x} ${y}`;
      })
      .join('');
  }

  protected readonly shown = computed(() => {
    const mark = this.marks()[this.active() ?? -1];
    return (
      mark && {
        ...mark,
        when: this.when(mark.time),
        text: mark.values.map(v => this.text(v)).join(' / '),
      }
    );
  });

  protected readonly ends = computed(() => {
    const marks = this.marks();
    return {
      from: marks.length > 1 ? this.when(marks[0].time) : '',
      to: marks.length ? this.when(marks[marks.length - 1].time) : '',
    };
  });

  protected readonly summary = computed(() => {
    const names = this.lines().length ? this.lines() : [this.label()];
    const points = this.points();
    if (!points.length) return `${this.label()}: no data`;
    const parts = names.map((name, line) => {
      const values = points.map(p => p.values[line]);
      const [now, low, high] = [
        values[values.length - 1],
        Math.min(...values),
        Math.max(...values),
      ].map(v => this.text(v));
      return `${name}: ${now} now, from ${low} to ${high}`;
    });
    return this.lines().length
      ? `${this.label()}. ${parts.join('. ')}`
      : parts[0];
  });

  protected y(value: number): number {
    return HEIGHT - (this.share(value) / 100) * HEIGHT;
  }

  /** The height on the plot, 0..100. */
  protected share(value: number): number {
    return (value / this.top()) * 100;
  }

  protected text(value: number): string {
    return this.percent() ? `${value}%` : rate(value);
  }

  protected point(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = ((event.clientX - box.left) / (box.width || 1)) * 100;
    let best: number | null = null;
    this.marks().forEach((m, i, all) => {
      if (best === null || Math.abs(m.x - x) < Math.abs(all[best].x - x)) {
        best = i;
      }
    });
    this.active.set(best);
  }

  private when(time: number): string {
    return dateTimeText(time);
  }
}
