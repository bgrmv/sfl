import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  detailsOf,
  POSITION_DETAILS,
  POSITION_ROLES,
  type EnumPlayerPosition,
} from '@sfl/schemas';
import { NgTemplateOutlet } from '@angular/common';
import { PositionTileComponent } from './position-tile';

interface FilterOption {
  key: string;
  /** Role and detail of the tile; a word instead when there is no tile. */
  role: string | null;
  detail: string | null;
  word: string;
  name: string;
  count: number;
  on: boolean;
  /** What pressing the chosen option emits: one step back. */
  back: string;
}

const players = (n: number) => `${n} ${n === 1 ? 'player' : 'players'}`;

/**
 * The position filter of a list of players (S10.113): the roles in the first row, the sides of the
 * chosen role in the second, both as tiles of the codes with the number of players each would
 * leave. The second row keeps its place when the role has no sides, so nothing below moves.
 * Pressing the chosen option again steps back: a side to its role, a role to all.
 */
@Component({
  selector: 'sfl-position-filter',
  imports: [NgTemplateOutlet, PositionTileComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label()' },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .roles,
    .dirs {
      display: flex;
      align-items: center;
      gap: 4px;
      min-height: 36px;
    }
    .roles {
      flex-wrap: wrap;
    }
    /* One line that scrolls rather than wraps: the bar never changes its height */
    .dirs {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding-left: 10px;
      border-left: 2px solid var(--sfl-border);
      scrollbar-width: thin;
    }
    .opt {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 0 8px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
      cursor: pointer;
      transition:
        border-color 0.15s ease,
        background-color 0.15s ease;
    }
    .opt:hover:not(:disabled) {
      border-color: var(--sfl-muted);
    }
    .opt:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .opt[aria-checked='true'] {
      border-color: var(--sfl-accent);
      box-shadow: inset 0 0 0 1px var(--sfl-accent);
      background: color-mix(in srgb, var(--sfl-accent) 14%, transparent);
    }
    .opt:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .n {
      min-width: 1.2em;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .opt[aria-checked='true'] .n {
      color: var(--sfl-text);
    }
    .hint {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
      .opt {
        transition: none;
      }
    }
  `,
  template: `
    <div
      class="roles"
      role="radiogroup"
      aria-label="Role"
    >
      @for (o of roles(); track o.key) {
        <ng-container
          [ngTemplateOutlet]="opt"
          [ngTemplateOutletContext]="{ $implicit: o }"
        />
      }
    </div>
    <div
      class="dirs"
      role="radiogroup"
      [attr.aria-label]="'Side of the ' + roleName()"
    >
      @for (o of sides(); track o.key) {
        <ng-container
          [ngTemplateOutlet]="opt"
          [ngTemplateOutletContext]="{ $implicit: o }"
        />
      } @empty {
        <span class="hint">
          Choose DEF, MID or FWD to narrow by side: sea, centre, dune.
        </span>
      }
    </div>
    <ng-template
      #opt
      let-o
    >
      <button
        class="opt"
        type="button"
        role="radio"
        [attr.data-key]="o.key"
        [attr.aria-checked]="o.on"
        [attr.aria-label]="o.name"
        [attr.title]="o.name"
        [disabled]="!o.count && !o.on"
        (click)="press(o)"
      >
        @if (o.role) {
          <sfl-position-tile
            [role]="o.role"
            [detail]="o.detail"
          />
        } @else {
          <span aria-hidden="true">{{ o.word }}</span>
        }
        <span
          class="n"
          aria-hidden="true"
        >
          {{ o.count }}
        </span>
      </button>
    </ng-template>
  `,
})
export class PositionFilterComponent {
  /** `All`, a role (`DEF`), a code of a side (`DS`) or `None`. */
  readonly value = input.required<string>();
  /** Players each option would leave, by key (`positionCounts`); a missing key is nobody. */
  readonly counts = input<Readonly<Record<string, number>>>({});
  readonly label = input('Preferred position');
  readonly changed = output<string>();

  /** The role of the value: a code gives its role, the rest stays as it is. */
  protected readonly role = computed(() => {
    const v = this.value();
    return POSITION_DETAILS.find(d => d.short === v)?.role ?? v;
  });
  protected readonly roleName = computed(
    () =>
      POSITION_ROLES.find(r => r.code === this.role())?.name.toLowerCase() ??
      'role',
  );

  private count(key: string) {
    return this.counts()[key] ?? 0;
  }

  protected readonly roles = computed<FilterOption[]>(() => {
    const role = this.role();
    const word = (key: string, w: string, name: string): FilterOption => ({
      key,
      role: null,
      detail: null,
      word: w,
      name: `${name}, ${players(this.count(key))}`,
      count: this.count(key),
      on: role === key,
      back: 'All',
    });
    return [
      word('All', 'All', 'All positions'),
      ...POSITION_ROLES.map(r => ({
        key: r.code,
        role: r.code,
        detail: null,
        word: r.code,
        name: `${r.code}, ${r.name}, ${players(this.count(r.code))}`,
        count: this.count(r.code),
        on: role === r.code,
        back: 'All',
      })),
      word('None', 'None', 'No position'),
    ];
  });

  protected readonly sides = computed<FilterOption[]>(() => {
    const role = this.role();
    const details = detailsOf(role as EnumPlayerPosition);
    if (!details.length) return [];
    const value = this.value();
    return [
      {
        key: role,
        role: null,
        detail: null,
        word: 'Any side',
        name: `Any side, ${players(this.count(role))}`,
        count: this.count(role),
        on: value === role,
        back: role,
      },
      ...details.map(d => ({
        key: d.short,
        role,
        detail: d.code,
        word: d.short,
        name: `${d.short}, ${d.name}, ${players(this.count(d.short))}`,
        count: this.count(d.short),
        on: value === d.short,
        back: role,
      })),
    ];
  });

  protected press(o: FilterOption) {
    const next = o.on ? o.back : o.key;
    if (next !== this.value()) this.changed.emit(next);
  }
}
