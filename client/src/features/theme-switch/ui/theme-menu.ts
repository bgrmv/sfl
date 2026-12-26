import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { ThemeStore } from '@shared/store/theme.store';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { IconComponent } from '@shared/ui/kit/icon';
import { ThemeSwitchComponent } from './theme-switch';

/**
 * The theme in the header: a button with the three choices behind it. A disclosure (WAI-ARIA
 * APG) as the account menu: Escape, a click outside and the focus that leaves close it.
 */
@Component({
  selector: 'sfl-theme-menu',
  imports: [IconComponent, ThemeSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'outside($event)',
    '(keydown.escape)': 'close()',
    '(focusout)': 'left($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--sfl-target);
      height: var(--sfl-target);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      cursor: pointer;
    }
    button:hover,
    button[aria-expanded='true'] {
      border-color: var(--sfl-accent);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .panel {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 30;
      padding: var(--sfl-gap);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      width: max-content;
    }
  `,
  template: `
    <button
      #trigger
      type="button"
      aria-controls="theme-panel"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      [title]="label()"
      (click)="open.set(!open())"
    >
      <sfl-icon name="theme" />
    </button>
    @if (open()) {
      <div
        id="theme-panel"
        class="panel"
      >
        <sfl-theme-switch />
      </div>
    }
  `,
})
export class ThemeMenuComponent {
  private readonly theme = inject(ThemeStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger =
    viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly open = signal(false);
  protected readonly label = computed(() => {
    const words = SHELL_TEXTS().theme;
    return `${words.name}: ${words[this.theme.choice()]}`;
  });

  protected close() {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected left(event: FocusEvent) {
    const to = event.relatedTarget as Node | null;
    if (to && !this.host.nativeElement.contains(to)) this.open.set(false);
  }

  protected outside(event: Event) {
    if (!this.host.nativeElement.contains(event.target as Node))
      this.open.set(false);
  }
}
