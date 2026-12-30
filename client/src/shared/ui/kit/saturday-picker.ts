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
  saturdaysOfSeason,
  seasonOf,
  seasonStart,
} from '@sfl/domain';
import { monthName } from '../../lib/dates';

const DOWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Cell {
  blank: boolean;
  date: Date;
  day: number;
  saturday: boolean;
  selected: boolean;
  taken: boolean;
  first: boolean;
  /** Can be pressed: a Saturday, or any other day for a friendly game (S10.231). */
  open: boolean;
  /** A day outside the season the picker is held to. */
  outside: boolean;
  week: number;
  label: string;
}

/**
 * Calendar of the game date: only Saturdays can be pressed, or only the other days for a friendly
 * game (S10.231); a closed day is pale. The Saturdays of the league use the accent, the small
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
    .day.open {
      color: var(--sfl-text);
      border-color: var(--sfl-chip);
      cursor: pointer;
    }
    .day.open:hover {
      border-color: var(--sfl-accent);
    }
    .day.sat {
      color: var(--sfl-accent);
      background: var(--sfl-surface-2);
      border-color: var(--sfl-chip);
      font-weight: 700;
      cursor: pointer;
      /* Room for the number of the game above the day */
      padding: 10px 0 0;
    }
    .day.sat:hover {
      border-color: var(--sfl-accent);
    }
    .day.taken {
      color: var(--sfl-muted);
      background: transparent;
      border-style: dashed;
      text-decoration: line-through;
      cursor: not-allowed;
    }
    .day.closed,
    .day.outside {
      color: var(--sfl-muted);
      background: transparent;
      opacity: 0.45;
      cursor: not-allowed;
    }
    .nav:disabled {
      opacity: 0.35;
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
      [attr.aria-label]="
        friendly()
          ? 'Game date, any day but a Saturday'
          : 'Game date, Saturdays only'
      "
    >
      <button
        type="button"
        class="nav"
        aria-label="Previous month"
        [disabled]="!canBack()"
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
        [disabled]="!canForward()"
        (click)="shift(1)"
      >
        ›
      </button>
    </div>
    <div class="grid">
      @for (d of dows; track d) {
        <span
          class="dow"
          [class.sat]="d === 'Sat' && !friendly()"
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
            [class.open]="c.open"
            [class.sat]="c.saturday && c.open"
            [class.closed]="!c.open"
            [class.selected]="c.selected"
            [class.taken]="c.taken"
            [class.first]="c.first && c.open"
            [class.outside]="c.outside"
            [disabled]="!c.open || c.taken || c.outside"
            [attr.aria-pressed]="c.open ? c.selected : null"
            [attr.aria-label]="c.label"
            (click)="pick(c)"
          >
            {{ c.day }}
            @if (c.saturday && c.open) {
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
      @if (friendly()) {
        Any day of the season but the Saturdays: they are for the league.
        Crossed out: a friendly game is already saved on that day.
      } @else {
        Small number: game number. Underline: game 1 of the season. Crossed out:
        a game is already saved on that day.
      }
    </p>
  `,
})
export class SaturdayPickerComponent {
  /** The chosen Saturday, UTC midnight; `null` before a choice. */
  readonly value = model<Date | null>(null);
  /** The Saturdays (UTC midnight, ms) that already have a saved game; the chosen one stays free. */
  readonly taken = input<readonly number[]>([]);
  /** A friendly game: every day but the Saturdays, they are of the league (S10.231); its `taken` are the friendly games. */
  readonly friendly = input(false);
  /**
   * The season the date must stay in (S10.103): its Saturdays only, from the first Saturday
   * from 1 December to the last before the next season; `null` for any Saturday.
   */
  readonly season = input<number | null>(null);
  private readonly bounds = computed(() => {
    const season = this.season();
    if (!season) return null;
    const days = saturdaysOfSeason(season);
    return {
      first: days[0],
      // The days after the last Saturday are still of the season
      last: this.friendly()
        ? new Date(seasonStart(season + 1).getTime() - 86_400_000)
        : days[days.length - 1],
    };
  });
  private readonly monthOf = (d: Date) =>
    d.getUTCFullYear() * 12 + d.getUTCMonth();
  protected readonly canBack = computed(() => {
    const b = this.bounds();
    const { year, month } = this.view();
    return !b || year * 12 + month > this.monthOf(b.first);
  });
  protected readonly canForward = computed(() => {
    const b = this.bounds();
    const { year, month } = this.view();
    return !b || year * 12 + month < this.monthOf(b.last);
  });

  protected readonly dows = DOWS;

  /** Month on show: the month of the value, else the current one. */
  private readonly view = linkedSignal(() => {
    let d = this.value() ?? new Date();
    // The month on show stays in the season
    const b = this.bounds();
    if (b && d < b.first) d = b.first;
    if (b && d > b.last) d = b.last;
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  protected readonly title = computed(
    () => `${monthName(this.view().month)} ${this.view().year}`,
  );

  protected readonly cells = computed<Cell[]>(() => {
    const { year, month } = this.view();
    const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const chosen = this.value()?.getTime();
    const taken = new Set(this.taken());
    const b = this.bounds();
    const friendly = this.friendly();
    const out: Cell[] = [];
    for (let i = 0; i < lead; i++) {
      out.push({
        blank: true,
        date: new Date(Date.UTC(year, month, 1 - lead + i)),
        day: 0,
        saturday: false,
        open: false,
        selected: false,
        taken: false,
        first: false,
        outside: false,
        week: 0,
        label: '',
      });
    }
    for (let day = 1; day <= days; day++) {
      const date = new Date(Date.UTC(year, month, day));
      const saturday = isGameDay(date);
      const open = saturday !== friendly;
      const season = seasonOf(date);
      const week = gameWeek(date);
      const text = `${day} ${monthName(month)} ${year}`;
      const busy =
        open && date.getTime() !== chosen && taken.has(date.getTime());
      const game = `game ${week} of season ${seasonLabel(season)}`;
      const outside = !!b && (date < b.first || date > b.last);
      out.push({
        blank: false,
        date,
        day,
        saturday,
        open,
        selected: open && date.getTime() === chosen,
        taken: busy,
        first: saturday && date.getTime() === seasonStart(season).getTime(),
        outside,
        week,
        label: friendly
          ? `${text}${
              saturday
                ? ', a Saturday of the league, closed'
                : outside
                  ? `, outside season ${seasonLabel(this.season()!)}`
                  : busy
                    ? ', a friendly game is already saved'
                    : ''
            }`
          : !saturday
            ? `${text}, not a game day`
            : outside
              ? `Saturday ${text}, outside season ${seasonLabel(this.season()!)}`
              : busy
                ? `Saturday ${text}, ${game} is already saved`
                : `Saturday ${text}, ${game}`,
      });
    }
    return out;
  });

  protected shift(by: number) {
    if ((by < 0 && !this.canBack()) || (by > 0 && !this.canForward())) return;
    const { year, month } = this.view();
    const d = new Date(Date.UTC(year, month + by, 1));
    this.view.set({ year: d.getUTCFullYear(), month: d.getUTCMonth() });
  }

  protected pick(cell: Cell) {
    if (cell.open && !cell.taken && !cell.outside) this.value.set(cell.date);
  }
}
