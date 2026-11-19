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

export interface PositionOption {
  code: string;
  name: string;
  icon: string;
}

/** Codes are the values of `EnumPlayerPosition` (GLOSSARY: Position); the icons are the sprite of S10.26. */
export const POSITIONS: readonly PositionOption[] = [
  { code: 'GK', name: 'Goalkeeper', icon: 'pos-gk' },
  { code: 'DEF', name: 'Defender', icon: 'pos-def' },
  { code: 'MID', name: 'Midfielder', icon: 'pos-mid' },
  { code: 'FRWD', name: 'Forward', icon: 'pos-fwd' },
];

let seq = 0;

/**
 * Position picker: a button with a listbox (WAI-ARIA), so the list can show icons, which a native
 * `<select>` cannot. On a phone the list is replaced with a row of large buttons (S10.28).
 * The icon never carries the meaning alone: the code and the name are always next to it.
 */
@Component({
  selector: 'sfl-position-select',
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
    @media (max-width: 640px) {
      .trigger,
      .list {
        display: none;
      }
      .row {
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
      [attr.aria-label]="label() + ': ' + (current()?.name ?? 'none')"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown)="onKey($event)"
    >
      @if (current(); as c) {
        <sfl-icon
          [name]="c.icon"
          [size]="20"
        />
        <span class="code">{{ c.code }}</span>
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
        @for (o of items(); track o.code; let i = $index) {
          <li
            class="opt"
            role="option"
            tabindex="-1"
            [id]="uid + '-' + i"
            [class.active]="i === active()"
            [attr.aria-selected]="o.code === value()"
            (click)="pick(o.code)"
            (keydown.enter)="pick(o.code)"
          >
            @if (o.icon) {
              <sfl-icon
                [name]="o.icon"
                [size]="20"
              />
            }
            <span class="code">{{ o.code || '—' }}</span>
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
          <sfl-icon
            [name]="o.icon"
            [size]="24"
          />
          {{ o.code }}
        </button>
      }
    </div>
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
  readonly label = input('Position');
  readonly invalid = input(false);
  readonly disabled = input(false);

  protected readonly uid = `sfl-pos-${++seq}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  /** First item clears the value. */
  protected readonly items = computed<PositionOption[]>(() => [
    { code: '', name: 'No position', icon: '' },
    ...POSITIONS,
  ]);
  protected readonly current = computed(
    () => POSITIONS.find(p => p.code === this.value()) ?? null,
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

  protected pick(code: string) {
    this.value.set(code);
    this.open.set(false);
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
        this.pick(this.items()[this.active()].code);
        break;
      case 'Escape':
      case 'Tab':
        this.open.set(false);
        break;
    }
  }

  private show() {
    const at = this.items().findIndex(o => o.code === this.value());
    this.active.set(Math.max(at, 0));
    this.open.set(true);
  }
}
