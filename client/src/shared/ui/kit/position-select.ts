import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  detailsOf,
  EnumPlayerPosition,
  isValidPosition,
  positionName,
  POSITION_ROLES,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import { PositionTileComponent } from './position-tile';

export interface PositionOption {
  code: string;
  name: string;
  icon: string;
}

/** Roles from the catalogue of `@sfl/schemas` (GLOSSARY: Position); drawn as tiles of the board (S10.113). */
export const POSITIONS: readonly PositionOption[] = POSITION_ROLES.map(r => ({
  code: r.code,
  name: r.name,
  icon: r.icon,
}));

/** A row of the dropdown: a role (a sector) or a direction under it (a sub-option). */
export interface PositionRow {
  role: string;
  detail: string;
  code: string;
  name: string;
  /** Tooltip: the full name with the role. */
  title: string;
  icon: string;
  level: 0 | 1;
}

let seq = 0;

/**
 * Position picker: a button with a listbox (WAI-ARIA), so the list can show icons, which a native
 * `<select>` cannot. On a phone the list is replaced with a row of large buttons (S10.28).
 * The icon never carries the meaning alone: the code and the name are always next to it.
 */
@Component({
  selector: 'sfl-position-select',
  imports: [PositionTileComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.fill]': 'fill()',
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onDocClick($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }
    :host(.fill) {
      display: block;
    }
    :host(.fill) .trigger {
      width: 100%;
      min-width: 0;
    }
    :host(.fill) .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .trigger {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 150px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: inherit;
      cursor: pointer;
      text-align: left;
    }
    .trigger:focus-visible,
    .opt:focus-visible,
    .big:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .trigger.bad {
      border-color: var(--sfl-neg);
    }
    .code {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .name {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .err {
      display: block;
      margin-top: 4px;
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-xs);
    }
    .list {
      position: absolute;
      z-index: 10;
      top: calc(100% + 4px);
      left: 0;
      min-width: 100%;
      margin: 0;
      padding: 4px;
      list-style: none;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
      padding: 0 10px;
      border-radius: var(--sfl-radius);
      cursor: pointer;
    }
    .opt.sub {
      padding-left: 28px;
      min-height: 36px;
    }
    .opt.head {
      margin-top: 2px;
      font-weight: 700;
    }
    .opt.sub .code {
      font-weight: 600;
    }
    .opt.active,
    .opt:hover {
      background: var(--sfl-surface-2);
    }
    .opt[aria-selected='true'] .code {
      color: var(--sfl-accent);
    }
    .row {
      display: none;
      gap: 8px;
    }
    .big {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 56px;
      min-height: 56px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .big[aria-checked='true'] {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .details {
      display: none;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: var(--sfl-target);
      padding: 0 10px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .chip:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .chip[aria-checked='true'] {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    @media (max-width: 640px) {
      .trigger,
      .list {
        display: none;
      }
      .row {
        display: flex;
      }
      .details {
        display: flex;
      }
    }
  `,
  template: `
    <button
      type="button"
      class="trigger"
      [class.bad]="invalid()"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-controls]="open() ? uid + '-list' : null"
      [attr.aria-describedby]="invalid() ? uid + '-err' : null"
      [attr.aria-expanded]="open()"
      [attr.aria-activedescendant]="open() ? uid + '-' + active() : null"
      [attr.aria-label]="label() + ': ' + (title() || 'none')"
      [attr.title]="title() || null"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown)="onKey($event)"
    >
      @if (current(); as c) {
        <sfl-position-tile
          class="code"
          [role]="c.role"
          [detail]="c.detail"
        />
        <span class="name">{{ c.name }}</span>
      } @else {
        <span class="name">—</span>
      }
    </button>
    @if (open()) {
      <ul
        class="list"
        role="listbox"
        [id]="uid + '-list'"
        (mousedown)="$event.preventDefault()"
        [attr.aria-label]="label()"
      >
        @for (o of items(); track o.role + o.detail; let i = $index) {
          <li
            class="opt"
            role="option"
            tabindex="-1"
            [id]="uid + '-' + i"
            [class.active]="i === active()"
            [class.sub]="o.level === 1"
            [class.head]="o.level === 0 && !!o.role"
            [attr.title]="o.title || null"
            [attr.aria-selected]="isChosen(o)"
            (click)="pickRow(o)"
            (keydown.enter)="pickRow(o)"
          >
            @if (o.role) {
              <sfl-position-tile
                class="code"
                [role]="o.role"
                [detail]="o.detail"
              />
            } @else {
              <span class="code">—</span>
            }
            <span class="name">{{ o.name }}</span>
          </li>
        }
      </ul>
    }
    <div
      class="row"
      role="radiogroup"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [attr.aria-describedby]="invalid() ? uid + '-err' : null"
      [attr.aria-label]="label()"
    >
      @for (o of positions; track o.code) {
        <button
          type="button"
          class="big"
          role="radio"
          [attr.aria-checked]="o.code === value()"
          [attr.aria-label]="o.name"
          [disabled]="disabled()"
          (click)="pick(o.code)"
        >
          <sfl-position-tile [role]="o.code" />
        </button>
      }
    </div>
    @if (detailOptions().length) {
      <div
        class="details"
        role="radiogroup"
        aria-label="Direction"
      >
        @for (d of detailOptions(); track d.code) {
          <button
            type="button"
            class="chip"
            role="radio"
            [attr.aria-checked]="d.code === detail()"
            [attr.aria-label]="d.name"
            [attr.title]="d.name"
            [disabled]="disabled()"
            (click)="pickDetail(d.code)"
          >
            <sfl-position-tile
              class="chip-code"
              [role]="d.role"
              [detail]="d.code"
            />
          </button>
        }
      </div>
    }
    @if (missingDetail()) {
      <span
        class="err"
        role="alert"
      >
        Choose a direction
      </span>
    }
    @if (invalid()) {
      <span
        class="err"
        role="alert"
        [id]="uid + '-err'"
      >
        No position
      </span>
    }
  `,
})
export class PositionSelectComponent {
  /** Code of the position, empty string when none. */
  readonly value = model('');
  /** Direction inside the role (SEA, HOLD, CENTER, ATTACK, DUNE), empty string when none. */
  readonly detail = model('');
  readonly label = input('Position');
  readonly invalid = input(false);
  /** Takes the whole width of its cell: a column of pickers has one width and one edge. */
  readonly fill = input(false);
  /**
   * The direction is optional now and becomes mandatory after S27: the switch is off until then.
   * When on, a role that has directions asks for one.
   */
  readonly requireDetail = input(false);
  readonly disabled = input(false);

  protected readonly uid = `sfl-pos-${++seq}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  readonly picked = output<{ role: string; detail: string }>();

  /** The first row clears the value; then every role with its directions under it. */
  protected readonly items = computed<PositionRow[]>(() => [
    {
      role: '',
      detail: '',
      code: '',
      name: 'No position',
      title: '',
      icon: '',
      level: 0,
    },
    ...POSITION_ROLES.flatMap((r): PositionRow[] => [
      {
        role: r.code,
        detail: '',
        code: r.code,
        name: r.name,
        title: positionName(r.code),
        icon: r.icon,
        level: 0,
      },
      ...detailsOf(r.code).map((d): PositionRow => ({
        role: r.code,
        detail: d.code,
        code: d.short,
        name: d.name,
        title: positionName(r.code, d.code),
        icon: '',
        level: 1,
      })),
    ]),
  ]);
  protected readonly detailOptions = computed(() =>
    detailsOf(this.value() as EnumPlayerPosition),
  );
  /** What the button shows: the direction when there is one, else the role. */
  protected readonly current = computed(() => {
    const row = this.items().find(
      o => o.role === this.value() && o.detail === this.detail(),
    );
    return row?.role
      ? row
      : (this.items().find(
          o => o.role === this.value() && !o.detail && o.role,
        ) ?? null);
  });
  protected readonly missingDetail = computed(
    () =>
      this.requireDetail() && this.detailOptions().length > 0 && !this.detail(),
  );
  protected readonly title = computed(() =>
    this.value()
      ? positionName(
          this.value() as EnumPlayerPosition,
          (this.detail() || null) as EnumPlayerPositionDetail | null,
        )
      : '',
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected onFocusOut(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.open.set(false);
  }

  protected onDocClick(e: Event) {
    if (!this.host.nativeElement.contains(e.target as Node))
      this.open.set(false);
  }

  protected toggle() {
    if (this.open()) this.open.set(false);
    else this.show();
  }

  protected isChosen(o: PositionRow) {
    return o.role === this.value() && o.detail === this.detail();
  }

  protected pickRow(o: PositionRow) {
    this.pick(o.role, o.detail);
  }

  /** Without `detail` the direction stays when it still belongs to the new role, else it goes. */
  protected pick(code: string, detail?: string) {
    this.value.set(code);
    this.open.set(false);
    const keep =
      detail ??
      (isValidPosition(
        (code || null) as EnumPlayerPosition | null,
        (this.detail() || null) as EnumPlayerPositionDetail | null,
      )
        ? this.detail()
        : '');
    this.detail.set(keep);
    this.picked.emit({ role: code, detail: keep });
  }

  /** The chosen direction is clicked again: the choice is cleared (the direction is optional). */
  protected pickDetail(code: string) {
    const next = this.detail() === code ? '' : code;
    this.detail.set(next);
    this.picked.emit({ role: this.value(), detail: next });
  }

  protected onKey(e: KeyboardEvent) {
    const last = this.items().length - 1;
    if (!this.open()) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        this.show();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this.active.update(i => Math.min(i + 1, last));
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.active.update(i => Math.max(i - 1, 0));
        break;
      case 'Home':
        e.preventDefault();
        this.active.set(0);
        break;
      case 'End':
        e.preventDefault();
        this.active.set(last);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.pickRow(this.items()[this.active()]);
        break;
      case 'Escape':
      case 'Tab':
        this.open.set(false);
        break;
    }
  }

  private show() {
    const at = this.items().findIndex(o => this.isChosen(o));
    this.active.set(Math.max(at, 0));
    this.open.set(true);
  }
}
