import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  model,
} from '@angular/core';
import {
  gameWeek,
  isGameDay,
  seasonLabel,
  seasonOf,
  seasonStart,
} from '@sfl/domain';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DOWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Cell {
  blank: boolean;
  date: Date;
  day: number;
  saturday: boolean;
  selected: boolean;
  taken: boolean;
  first: boolean;
  week: number;
  label: string;
}

/**
 * Calendar of the game date: only Saturdays can be pressed, they use the accent, the small
 * number is the game number of the season (`@sfl/domain`, S10.82). The value is the Saturday
 * as a UTC midnight date; the board is `SaturdayPicker` of the UI kit canvas.
 */
@Component({
  selector: 'sfl-saturday-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      max-width: 340px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      padding: 12px;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .title {
      font: 600 19px var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .nav {
      width: var(--sfl-target);
      height: var(--sfl-target);
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-muted);
      font-size: 22px;
      cursor: pointer;
    }
    .nav:hover {
      color: var(--sfl-text);
      background: var(--sfl-surface-2);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 4px;
      text-align: center;
    }
    .dow {
      font-size: var(--sfl-fs-label);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--sfl-muted);
      padding-bottom: 4px;
    }
    .dow.sat {
      color: var(--sfl-accent);
      font-weight: 700;
    }
    .day {
      position: relative;
      height: var(--sfl-target);
      border-radius: var(--sfl-radius);
      border: 1px solid transparent;
      background: transparent;
      color: var(--sfl-muted);
      font: inherit;
      font-variant-numeric: tabular-nums;
      cursor: not-allowed;
    }
    .day.sat {
      color: var(--sfl-accent);
      background: var(--sfl-surface-2);
      border-color: var(--sfl-chip);
      font-weight: 700;
      cursor: pointer;
    }
    .day.sat:hover {
      border-color: var(--sfl-accent);
    }
    .day.sat.taken {
      color: var(--sfl-muted);
      background: transparent;
      border-style: dashed;
      text-decoration: line-through;
      cursor: not-allowed;
    }
    .day.selected {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wk {
      position: absolute;
      top: 2px;
      right: 4px;
      font-size: 10px;
      font-weight: 600;
      opacity: 0.85;
    }
    .day.first::after {
      content: '';
      position: absolute;
      left: 8px;
      right: 8px;
      bottom: 4px;
      height: 2px;
      background: currentColor;
    }
    .hint {
      margin: 10px 0 0;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 1px;
    }
  `,
  template: `
    <div
      class="head"
      role="group"
      aria-label="Game date, Saturdays only"
    >
      <button
        type="button"
        class="nav"
        aria-label="Previous month"
        (click)="shift(-1)"
      >
        ‹
      </button>
      <strong
        class="title"
        aria-live="polite"
      >
        {{ title() }}
      </strong>
      <button
        type="button"
        class="nav"
        aria-label="Next month"
        (click)="shift(1)"
      >
        ›
      </button>
    </div>
    <div class="grid">
      @for (d of dows; track d) {
        <span
          class="dow"
          [class.sat]="d === 'Sat'"
        >
          {{ d }}
        </span>
      }
      @for (c of cells(); track c.date.getTime() + (c.blank ? 'b' : '')) {
        @if (c.blank) {
          <span></span>
        } @else {
          <button
            type="button"
            class="day"
            [class.sat]="c.saturday"
            [class.selected]="c.selected"
            [class.taken]="c.taken"
            [class.first]="c.first"
            [disabled]="!c.saturday || c.taken"
            [attr.aria-pressed]="c.saturday ? c.selected : null"
            [attr.aria-label]="c.label"
            (click)="pick(c)"
          >
            {{ c.day }}
            @if (c.saturday) {
              <span
                class="wk"
                aria-hidden="true"
              >
                {{ c.week }}
              </span>
            }
          </button>
        }
      }
    </div>
    <p class="hint">
      Small number: game number. Underline: game 1 of the season. Crossed out: a
      game is already saved on that day.
    </p>
  `,
})
export class SaturdayPickerComponent {
  /** The chosen Saturday, UTC midnight; `null` before a choice. */
  readonly value = model<Date | null>(null);
  /** The Saturdays (UTC midnight, ms) that already have a saved game; the chosen one stays free. */
  readonly taken = input<readonly number[]>([]);

  protected readonly dows = DOWS;

  /** Month on show: the month of the value, else the current one. */
  private readonly view = linkedSignal(() => {
    const d = this.value() ?? new Date();
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  protected readonly title = computed(
    () => `${MONTHS[this.view().month]} ${this.view().year}`,
  );

  protected readonly cells = computed<Cell[]>(() => {
    const { year, month } = this.view();
    const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const chosen = this.value()?.getTime();
    const taken = new Set(this.taken());
    const out: Cell[] = [];
    for (let i = 0; i < lead; i++) {
      out.push({
        blank: true,
        date: new Date(Date.UTC(year, month, 1 - lead + i)),
        day: 0,
        saturday: false,
        selected: false,
        taken: false,
        first: false,
        week: 0,
        label: '',
      });
    }
    for (let day = 1; day <= days; day++) {
      const date = new Date(Date.UTC(year, month, day));
      const saturday = isGameDay(date);
      const season = seasonOf(date);
      const week = gameWeek(date);
      const text = `${day} ${MONTHS[month]} ${year}`;
      const busy =
        saturday && date.getTime() !== chosen && taken.has(date.getTime());
      const game = `game ${week} of season ${seasonLabel(season)}`;
      out.push({
        blank: false,
        date,
        day,
        saturday,
        selected: saturday && date.getTime() === chosen,
        taken: busy,
        first: saturday && date.getTime() === seasonStart(season).getTime(),
        week,
        label: !saturday
          ? `${text}, not a game day`
          : busy
            ? `Saturday ${text}, ${game} is already saved`
            : `Saturday ${text}, ${game}`,
      });
    }
    return out;
  });

  protected shift(by: number) {
    const { year, month } = this.view();
    const d = new Date(Date.UTC(year, month + by, 1));
    this.view.set({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  }

  protected pick(cell: Cell) {
    if (cell.saturday && !cell.taken) this.value.set(cell.date);
  }
}
