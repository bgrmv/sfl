import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  metricInfo,
  metricRule,
  type MetricKey,
} from '@shared/config/metric-catalog';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { ButtonDirective } from './primitives';

let nextTip = 0;
import {
  OPS,
  opLabel,
  optionName,
  TableQuery,
  optionsOf,
  type Filter,
  type FilterOp,
} from '@shared/lib/table-query';
import { KIT_TEXTS } from '@shared/i18n/kit';

/**
 * Sortable column header: `<th sflSortKey="goals" [query]="q" class="r">Goals</th>`.
 * A click goes asc, desc, natural order; `aria-sort` tells it to a screen reader.
 */
@Component({
  // An attribute on <th> keeps the table markup valid and puts aria-sort on the header cell
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'th[sflSortKey]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The icon of the metric, the name and the arrow read as one label (owner 2026-12-22) */
    .head {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      vertical-align: middle;
    }
    .sort {
      all: unset;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      /* A short title («#») is 24px to hit too (WCAG 2.5.8) */
      min-width: 24px;
      min-height: 24px;
      font: inherit;
      letter-spacing: inherit;
      text-transform: inherit;
      color: inherit;
    }
    .sort:hover {
      color: var(--sfl-text);
    }
    .sort:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .arrow {
      font-size: 10px;
      color: var(--sfl-accent);
    }
    .arrow:empty {
      display: none;
    }
    /* The words of the metric, shown while the header is hovered or focused (owner 2026-12-22) */
    .head {
      position: relative;
    }
    .tip {
      position: absolute;
      z-index: 20;
      top: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      width: max-content;
      max-width: min(280px, 80vw);
      padding: 10px 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      color: var(--sfl-text);
      font: 400 var(--sfl-fs-xs) / 1.4 var(--sfl-font-body);
      letter-spacing: 0;
      text-transform: none;
      text-align: left;
      white-space: normal;
    }
    .tip[hidden] {
      display: none;
    }
    .tip b,
    .tip span {
      display: block;
    }
    .tip span {
      margin-top: 4px;
    }
    .tip .example {
      color: var(--sfl-muted);
    }
  `,
  host: { '[attr.aria-sort]': 'ariaSort()' },
  template: `
    <span class="head">
      <!-- The hint of the metric stays out of the sort button: a button in a button is invalid -->
      <ng-content select="sfl-metric-hint" />
      <button
        type="button"
        class="sort"
        [attr.aria-describedby]="info() ? tipId : null"
        (click)="query().toggle(sflSortKey())"
        (mouseenter)="tip.set(true)"
        (mouseleave)="tip.set(false)"
        (focus)="tip.set(true)"
        (blur)="tip.set(false)"
        (keydown.escape)="tip.set(false)"
      >
        <ng-content />
        <span
          class="arrow"
          aria-hidden="true"
        >
          {{ arrow() }}
        </span>
      </button>
      @if (info(); as m) {
        <span
          class="tip"
          role="tooltip"
          [id]="tipId"
          [hidden]="!tip()"
        >
          <b>{{ m.name }}</b>
          <span>{{ m.description }}</span>
          @if (rule(); as r) {
            <span>{{ r }}</span>
          }
          <span class="example">{{ t().metric.example }} {{ m.example }}</span>
        </span>
      }
    </span>
  `,
})
export class SortHeaderComponent {
  /** The metric of the column: its words show on hover or focus, no icon beside the name. */
  readonly metric = input<MetricKey | null>(null);
  private readonly system = inject(RatingSystemStore).system;
  protected readonly t = KIT_TEXTS;
  protected readonly tipId = `sfl-sort-tip-${++nextTip}`;
  protected readonly tip = signal(false);
  protected readonly info = computed(() => {
    const key = this.metric();
    return key ? metricInfo(key) : null;
  });
  protected readonly rule = computed(() => {
    const key = this.metric();
    return key ? metricRule(key, this.system()) : null;
  });
  readonly sflSortKey = input.required<string>();
  readonly query = input.required<TableQuery>();
  private readonly dir = computed(() => {
    const s = this.query().sort();
    return s?.key === this.sflSortKey() ? s.dir : null;
  });
  protected readonly arrow = computed(() =>
    this.dir() === 'asc' ? '▲' : this.dir() === 'desc' ? '▼' : '',
  );
  protected readonly ariaSort = computed(() =>
    this.dir() === 'asc'
      ? 'ascending'
      : this.dir() === 'desc'
        ? 'descending'
        : 'none',
  );
}

/**
 * Filters of a table, positive and negative: `Position is not GK`, `Goals ≥ 5`.
 * All filters must hold. The state lives in the page's `TableQuery`.
 */
@Component({
  selector: 'sfl-filter-bar',
  imports: [ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    select,
    input {
      min-height: 36px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 4px 2px 10px;
      border-radius: var(--sfl-radius-pill);
      border: 1px solid var(--sfl-border);
      font-size: 13px;
      background: var(--sfl-surface-2);
    }
    .chip.neg {
      border-color: var(--sfl-neg);
    }
    .chip button {
      all: unset;
      cursor: pointer;
      width: 22px;
      height: 22px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
    }
    .chip button:focus-visible {
      outline: 2px solid var(--sfl-accent);
    }
  `,
  template: `
    <form
      class="k-row"
      role="search"
      [attr.aria-label]="t().table.filters"
      (submit)="add($event)"
    >
      <select
        class="k-select"
        style="width: auto"
        [attr.aria-label]="t().table.column"
        (change)="pickField($any($event.target).value)"
      >
        @for (f of query().fields; track f.key) {
          <option [value]="f.key">{{ f.label }}</option>
        }
      </select>
      <select
        class="k-select"
        style="width: auto"
        [attr.aria-label]="t().table.condition"
        (change)="op.set($any($event.target).value)"
      >
        @for (o of ops(); track o) {
          <option
            [value]="o"
            [selected]="o === op()"
          >
            {{ label(o) }}
          </option>
        }
      </select>
      @if (type() === 'choice') {
        <select
          class="k-select"
          style="width: auto"
          [attr.aria-label]="t().table.value"
          (change)="value.set($any($event.target).value)"
        >
          <option
            value=""
            [selected]="value() === ''"
          >
            {{ t().table.choose }}
          </option>
          @for (o of options(); track o) {
            <option
              [value]="o"
              [selected]="o === value()"
            >
              {{ name(o) }}
            </option>
          }
        </select>
      } @else {
        <input
          class="k-input"
          style="width: 160px"
          [attr.aria-label]="t().table.value"
          [type]="type() === 'number' ? 'number' : 'text'"
          [placeholder]="t().table.enter"
          [value]="value()"
          (input)="value.set($any($event.target).value)"
        />
      }
      <button
        sflBtn
        size="sm"
        type="submit"
        [disabled]="value() === ''"
      >
        {{ t().table.add }}
      </button>
      @if (query().filters().length) {
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          (click)="query().clear()"
        >
          {{ t().table.clear }}
        </button>
      }
    </form>
    @if (query().filters().length) {
      <ul
        class="k-row"
        style="list-style: none; padding: 0; margin: 8px 0 0"
        [attr.aria-label]="t().table.active"
      >
        @for (f of query().filters(); track $index) {
          <li
            class="chip"
            [class.neg]="isNegative(f.op)"
          >
            {{ fieldLabel(f.field) }} {{ label(f.op) }}
            <b>{{ valueName(f) }}</b>
            <button
              type="button"
              [attr.aria-label]="t().table.remove(fieldLabel(f.field))"
              (click)="query().remove($index)"
            >
              ×
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class FilterBarComponent {
  readonly query = input.required<TableQuery>();
  protected readonly field = signal('');
  protected readonly op = signal<FilterOp | ''>('');
  protected readonly value = signal('');

  private readonly current = computed(
    () =>
      this.query().fields.find(f => f.key === this.field()) ??
      this.query().fields[0],
  );
  protected readonly type = computed(() => this.current().type);
  protected readonly ops = computed(() => OPS[this.type()]);
  protected readonly options = computed(() => optionsOf(this.current()));
  protected readonly t = KIT_TEXTS;
  protected readonly label = opLabel;
  protected name(value: string): string {
    return optionName(this.current(), value);
  }
  protected valueName({ field, value }: Filter): string {
    const of = this.query().fields.find(f => f.key === field);
    return of ? optionName(of, value) : value;
  }
  protected readonly isNegative = (o: FilterOp) =>
    o === 'isNot' || o === 'notContains' || o === 'lt' || o === 'gt';
  protected readonly fieldLabel = (key: string) =>
    this.query().fields.find(f => f.key === key)?.label ?? key;

  protected pickField(key: string) {
    this.field.set(key);
    this.op.set('');
    this.value.set('');
  }

  protected add(event: Event) {
    event.preventDefault();
    const op = this.ops().includes(this.op() as FilterOp)
      ? (this.op() as FilterOp)
      : this.ops()[0];
    if (this.value() === '') {
      return;
    }
    this.query().add({ field: this.current().key, op, value: this.value() });
    this.value.set('');
  }
}

/**
 * Ready lists for the fields with a choice (S10.189): `MVP: any`, one press instead of «field,
 * condition, value». The numbers and «is not» are under «More filters», the bar as it was.
 */
@Component({
  selector: 'sfl-ready-filters',
  imports: [FilterBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 8px;
    }
    .k-select {
      width: auto;
      max-width: 100%;
      min-height: 38px;
      padding-block: 4px;
    }
    .k-select.on {
      border-color: var(--sfl-accent);
    }
    /* A phone: two lists in a row, the table stays near */
    @media (max-width: 640px) {
      [role='group'] {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .k-select {
        width: 100%;
      }
    }
    summary {
      width: fit-content;
      padding: 6px 0;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      cursor: pointer;
    }
    sfl-filter-bar {
      margin-top: 4px;
    }
  `,
  template: `
    <div
      class="k-row"
      role="group"
      [attr.aria-label]="t().table.ready"
    >
      @for (f of lists(); track f.key) {
        <select
          class="k-select"
          [class.on]="query().picked(f.key)"
          [attr.aria-label]="f.label"
          (change)="query().pick(f.key, $any($event.target).value)"
        >
          <option
            value=""
            [selected]="!query().picked(f.key)"
          >
            {{ t().table.any(f.label) }}
          </option>
          @for (o of f.values; track o.value) {
            <option
              [value]="o.value"
              [selected]="o.value === query().picked(f.key)"
            >
              {{ f.label }}: {{ o.name }}
            </option>
          }
        </select>
      }
    </div>
    <details>
      <summary>{{ t().table.more }}</summary>
      <sfl-filter-bar [query]="query()" />
    </details>
  `,
})
export class ReadyFiltersComponent {
  readonly query = input.required<TableQuery>();
  protected readonly lists = computed(() =>
    this.query()
      .fields.filter(f => f.type === 'choice')
      .map(f => ({
        key: f.key,
        label: f.label,
        values: optionsOf(f).map(value => ({
          value,
          name: optionName(f, value),
        })),
      })),
  );
  protected readonly t = KIT_TEXTS;
}

/** Sort control for card views, where there are no column headers. */
@Component({
  selector: 'sfl-sort-select',
  imports: [ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label
      class="k-label"
      for="sort-by"
    >
      {{ t().table.sortBy }}
    </label>
    <select
      id="sort-by"
      class="k-select"
      style="width: auto; min-height: 36px"
      (change)="pick($any($event.target).value)"
    >
      <option
        value=""
        [selected]="!query().sort()"
      >
        {{ t().table.noSort }}
      </option>
      @for (f of query().fields; track f.key) {
        <option
          [value]="f.key"
          [selected]="query().sort()?.key === f.key"
        >
          {{ f.label }}
        </option>
      }
    </select>
    @if (query().sort(); as s) {
      <button
        sflBtn
        size="sm"
        variant="ghost"
        type="button"
        [attr.aria-label]="
          s.dir === 'asc' ? t().table.ascending : t().table.descending
        "
        (click)="flip()"
      >
        {{ s.dir === 'asc' ? '▲' : '▼' }}
      </button>
    }
  `,
  host: { class: 'k-row' },
})
export class SortSelectComponent {
  protected readonly t = KIT_TEXTS;
  readonly query = input.required<TableQuery>();
  protected pick(key: string) {
    this.query().sort.set(key ? { key, dir: 'desc' } : null);
  }
  protected flip() {
    const s = this.query().sort();
    if (s) {
      this.query().sort.set({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' });
    }
  }
}
