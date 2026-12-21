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
import { IconComponent } from './icon';

export interface IconOption {
  value: string;
  /** The full name: the tooltip and what a screen reader hears. */
  label: string;
  icon?: string;
  /** The colour of the icon, a `--sfl-*` token. */
  color?: string;
  /** A short text next to the icon, or instead of it: `—`, `1`, `2`. */
  short?: string;
}

let seq = 0;

/**
 * A small select with icons for a cell of a table (the MVP medal, the injury): a button with a
 * listbox (WAI-ARIA), since a native `<select>` cannot draw icons. The name is always in the
 * tooltip and the label, so the icon never carries the meaning alone.
 */
@Component({
  selector: 'sfl-icon-select',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onDocClick($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }
    .trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 52px;
      min-height: var(--sfl-target);
      padding: 0 6px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-sm) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .trigger:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
    .trigger:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .empty {
      color: var(--sfl-muted);
    }
    .caret {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .list {
      position: absolute;
      z-index: 10;
      top: calc(100% + 4px);
      right: 0;
      min-width: 100%;
      margin: 0;
      padding: 4px;
      list-style: none;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      text-align: left;
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 0 10px;
      border-radius: var(--sfl-radius);
      white-space: nowrap;
      cursor: pointer;
    }
    .opt.active,
    .opt:hover {
      background: var(--sfl-surface-2);
    }
    .opt[aria-selected='true'] {
      color: var(--sfl-accent);
    }
    .glyph {
      display: inline-grid;
      place-content: center;
      min-width: 20px;
      font-weight: 700;
    }
  `,
  template: `
    <button
      type="button"
      class="trigger"
      role="combobox"
      aria-haspopup="listbox"
      [attr.aria-controls]="open() ? uid + '-list' : null"
      [attr.aria-expanded]="open()"
      [attr.aria-activedescendant]="open() ? uid + '-' + active() : null"
      [attr.aria-label]="label() + ': ' + (current()?.label ?? 'none')"
      [attr.title]="hint() || current()?.label || null"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown)="onKey($event)"
    >
      @if (current(); as c) {
        @if (c.icon) {
          <sfl-icon
            [name]="c.icon"
            [size]="20"
            [style.color]="c.color ?? null"
          />
        }
        @if (c.short) {
          <span [class.empty]="!c.icon && !c.value">{{ c.short }}</span>
        }
      } @else {
        <span class="empty">—</span>
      }
      <span
        class="caret"
        aria-hidden="true"
      >
        ▾
      </span>
    </button>
    @if (open()) {
      <ul
        class="list"
        role="listbox"
        [id]="uid + '-list'"
        [attr.aria-label]="label()"
        (mousedown)="$event.preventDefault()"
      >
        @for (o of options(); track o.value; let i = $index) {
          <li
            class="opt"
            role="option"
            tabindex="-1"
            [id]="uid + '-' + i"
            [class.active]="i === active()"
            [attr.title]="o.label"
            [attr.aria-selected]="o.value === value()"
            (click)="pick(o)"
            (keydown.enter)="pick(o)"
          >
            <span class="glyph">
              @if (o.icon) {
                <sfl-icon
                  [name]="o.icon"
                  [size]="20"
                  [style.color]="o.color ?? null"
                />
              } @else {
                {{ o.short ?? '—' }}
              }
            </span>
            {{ o.label }}
          </li>
        }
      </ul>
    }
  `,
})
export class IconSelectComponent {
  readonly options = input.required<readonly IconOption[]>();
  readonly value = model('');
  readonly label = input.required<string>();
  /** A tooltip in place of the name of the chosen option. */
  readonly hint = input('');
  readonly disabled = input(false);
  readonly picked = output<string>();

  protected readonly uid = `sfl-isel-${++seq}`;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  protected readonly current = computed(
    () => this.options().find(o => o.value === this.value()) ?? null,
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

  protected pick(o: IconOption) {
    this.open.set(false);
    this.value.set(o.value);
    this.picked.emit(o.value);
  }

  protected onKey(e: KeyboardEvent) {
    const last = this.options().length - 1;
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
        this.pick(this.options()[this.active()]);
        break;
      case 'Escape':
      case 'Tab':
        this.open.set(false);
        break;
    }
  }

  private show() {
    const at = this.options().findIndex(o => o.value === this.value());
    this.active.set(Math.max(at, 0));
    this.open.set(true);
  }
}
