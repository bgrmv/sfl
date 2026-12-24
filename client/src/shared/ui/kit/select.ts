import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { IconComponent } from './icon';
import { AvatarComponent } from './primitives';
import { StatChipsComponent } from './stat-chips';
import {
  filterOptions,
  groupOptions,
  nextEnabled,
  type SelectOption,
} from './select-options';

let seq = 0;

/**
 * One select for the game wizard: search, groups, avatar, icon, small meta text, disabled options
 * with a reason (S10.83). ARIA combobox with a listbox (APG, select-only with a search field):
 * focus stays in the input, the cursor is `aria-activedescendant`. Board: `SmartSelect`.
 */
@Component({
  selector: 'sfl-select',
  imports: [AvatarComponent, IconComponent, StatChipsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocClick($event)',
  },
  styles: `
    :host {
      position: relative;
      display: block;
    }
    .field {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .field:focus-within {
      border-color: var(--sfl-accent);
    }
    .field.bad {
      border: 2px solid var(--sfl-neg);
    }
    input {
      flex: 1 1 auto;
      min-width: 0;
      height: 100%;
      padding: 8px 0;
      border: 0;
      background: transparent;
      color: var(--sfl-text);
      font: inherit;
      outline: none;
    }
    input::placeholder {
      color: var(--sfl-muted);
    }
    .clear {
      border: 0;
      background: transparent;
      color: var(--sfl-muted);
      cursor: pointer;
      font-size: 18px;
      min-width: 28px;
      min-height: 28px;
    }
    .list {
      position: absolute;
      z-index: 20;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      max-height: 340px;
      overflow: auto;
      margin: 0;
      padding: 0 0 4px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
    }
    .group {
      padding: 10px 12px 4px;
      font-size: var(--sfl-fs-label);
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border-left: 3px solid transparent;
      cursor: pointer;
    }
    .opt.active {
      background: var(--sfl-surface-2);
      border-left-color: var(--sfl-accent);
    }
    .opt[aria-disabled='true'] {
      cursor: not-allowed;
      color: var(--sfl-muted);
    }
    .opt.with-stats {
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .text {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }
    .meta {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .empty {
      margin: 0;
      padding: 18px 12px;
      color: var(--sfl-muted);
    }
    .err {
      display: block;
      margin-top: 4px;
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-xs);
    }
  `,
  template: `
    <div
      class="field"
      [class.bad]="error()"
    >
      @if (chosen(); as c) {
        @if (c.avatar && !open()) {
          <sfl-avatar
            [text]="c.avatar"
            [src]="c.photo ?? null"
            [size]="28"
          />
        }
      }
      <input
        type="text"
        role="combobox"
        autocomplete="off"
        [attr.aria-label]="label()"
        [attr.aria-expanded]="open()"
        aria-haspopup="listbox"
        aria-autocomplete="list"
        [attr.aria-controls]="uid + '-list'"
        [attr.aria-activedescendant]="
          open() && cursor() >= 0 ? uid + '-' + cursor() : null
        "
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() ? uid + '-err' : null"
        [placeholder]="placeholder()"
        [disabled]="disabled()"
        [value]="open() ? query() : (chosen()?.label ?? '')"
        (focus)="show()"
        (click)="show()"
        (input)="onInput($event)"
        (keydown)="onKey($event)"
      />
      @if (chosen() && !disabled()) {
        <button
          type="button"
          class="clear"
          [attr.aria-label]="'Clear ' + label()"
          (click)="clear()"
        >
          ×
        </button>
      }
    </div>
    @if (open()) {
      <div
        class="list"
        role="listbox"
        [id]="uid + '-list'"
        [attr.aria-label]="label()"
        (mousedown)="$event.preventDefault()"
      >
        @for (g of groups(); track g.title) {
          @if (g.title) {
            <div
              class="group"
              role="presentation"
            >
              {{ g.title }}
            </div>
          }
          @for (o of g.items; track o.id) {
            <div
              class="opt"
              role="option"
              [class.with-stats]="!!o.stats?.length"
              tabindex="-1"
              [id]="uid + '-' + indexOf(o)"
              [class.active]="indexOf(o) === cursor()"
              [attr.aria-selected]="o.id === value()"
              [attr.aria-disabled]="o.disabled ? 'true' : null"
              (click)="pick(o)"
              (keydown.enter)="pick(o)"
            >
              @if (o.avatar) {
                <sfl-avatar
                  [text]="o.avatar"
                  [src]="o.photo ?? null"
                  [size]="28"
                />
              } @else if (o.icon) {
                <sfl-icon
                  [name]="o.icon"
                  [size]="20"
                />
              }
              @if (o.stats?.length) {
                <span class="text">
                  <span class="label">{{ o.label }}</span>
                  <sfl-stat-chips [stats]="o.stats!" />
                </span>
              } @else {
                <span class="label">{{ o.label }}</span>
              }
              @if (o.disabled) {
                <span class="meta">{{ o.disabled }}</span>
              } @else if (o.meta) {
                <span class="meta">{{ o.meta }}</span>
              }
            </div>
          }
        } @empty {
          <p class="empty">Nothing matches. Clear the search.</p>
        }
      </div>
    }
    @if (error(); as e) {
      <span
        class="err"
        role="alert"
        [id]="uid + '-err'"
      >
        {{ e }}
      </span>
    }
  `,
})
export class SelectComponent {
  readonly options = input.required<readonly SelectOption[]>();
  /** Id of the chosen option, `null` when none. */
  readonly value = model<string | null>(null);
  readonly label = input.required<string>();
  readonly placeholder = input('Choose');
  readonly error = input('');
  readonly disabled = input(false);

  protected readonly uid = `sfl-select-${++seq}`;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly cursor = signal(-1);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly chosen = computed(
    () => this.options().find(o => o.id === this.value()) ?? null,
  );
  protected readonly groups = computed(() =>
    groupOptions(filterOptions(this.options(), this.query())),
  );
  private readonly flat = computed(() => this.groups().flatMap(g => g.items));

  protected indexOf(o: SelectOption) {
    return this.flat().indexOf(o);
  }

  protected show() {
    if (this.open() || this.disabled()) return;
    this.query.set('');
    const at = this.flat().findIndex(o => o.id === this.value());
    this.cursor.set(at >= 0 ? at : nextEnabled(this.flat(), -1, 1));
    this.open.set(true);
  }

  protected onInput(e: Event) {
    this.query.set((e.target as HTMLInputElement).value);
    this.open.set(true);
    this.cursor.set(nextEnabled(this.flat(), -1, 1));
  }

  protected pick(o: SelectOption) {
    if (o.disabled) return;
    this.value.set(o.id);
    this.open.set(false);
  }

  protected clear() {
    this.value.set(null);
    this.query.set('');
  }

  protected onDocClick(e: Event) {
    if (!this.host.nativeElement.contains(e.target as Node))
      this.open.set(false);
  }

  protected onKey(e: KeyboardEvent) {
    if (!this.open()) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.show();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this.cursor.update(i => nextEnabled(this.flat(), i, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.cursor.update(i => nextEnabled(this.flat(), i, -1));
        break;
      case 'Enter': {
        e.preventDefault();
        const o = this.flat()[this.cursor()];
        if (o) this.pick(o);
        break;
      }
      case 'Escape':
      case 'Tab':
        this.open.set(false);
        break;
    }
  }
}
