import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { format } from 'date-fns';
import { seasonLabel, seasonStart, weeksInSeason } from '@sfl/domain';

/** A UTC midnight date as the same calendar day in the local zone, for `format`. */
const local = (d: Date) =>
  new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * The seasons of the league, the given order (the latest first): the label, the first and the last
 * Saturday and the number of games. Board: `SaturdayPicker` (S10.82).
 */
@Component({
  selector: 'sfl-season-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      max-height: 360px;
      overflow: auto;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
    }
    .opt {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 10px;
      min-height: var(--sfl-target);
      padding: 6px 12px;
      border: 0;
      border-left: 3px solid transparent;
      background: transparent;
      color: var(--sfl-text);
      text-align: left;
      font: inherit;
      cursor: pointer;
    }
    .opt:hover {
      background: var(--sfl-surface-2);
    }
    .opt[aria-selected='true'] {
      background: var(--sfl-surface-2);
      border-left-color: var(--sfl-accent);
    }
    .opt:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: -2px;
    }
    strong {
      flex: 0 0 48px;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h3);
    }
    .range {
      flex: 1 1 auto;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .weeks {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
    }
  `,
  host: { role: 'listbox', '[attr.aria-label]': 'label()' },
  template: `
    @for (r of rows(); track r.season) {
      <button
        type="button"
        class="opt"
        role="option"
        [attr.aria-selected]="r.season === value()"
        (click)="value.set(r.season)"
      >
        <strong>{{ r.label }}</strong>
        <span class="range">{{ r.range }}</span>
        <span class="weeks">{{ r.weeks }} games</span>
      </button>
    }
  `,
})
export class SeasonListComponent {
  readonly seasons = input.required<readonly number[]>();
  /** The season named by the year it ends. */
  readonly value = model<number | null>(null);
  readonly label = input('Season');

  protected readonly rows = computed(() =>
    this.seasons().map(season => {
      const last = new Date(seasonStart(season + 1).getTime() - 7 * 86_400_000);
      return {
        season,
        label: seasonLabel(season),
        range: `${format(local(seasonStart(season)), 'd MMM yyyy')} – ${format(local(last), 'd MMM yyyy')}`,
        weeks: weeksInSeason(season),
      };
    }),
  );
}
