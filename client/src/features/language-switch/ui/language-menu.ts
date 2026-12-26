import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { LANGUAGE_NAMES, language } from '@shared/i18n';
import { SHELL_TEXTS } from '@shared/i18n/shell';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { IconComponent } from '@shared/ui/kit/icon';
import { LanguageSwitchComponent } from './language-switch';

/**
 * The language in the header (S10.203): a globe for who does not read the page and the letters
 * of the language that is on. No flags: a language is not a country. A disclosure (WAI-ARIA
 * APG) as the theme beside it.
 */
@Component({
  selector: 'sfl-language-menu',
  imports: [IconComponent, LanguageSwitchComponent],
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
      gap: 6px;
      padding: 0 10px;
      min-width: var(--sfl-target);
      height: var(--sfl-target);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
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
    /* The smallest phones have room for the globe alone */
    @media (max-width: 359px) {
      .letters {
        display: none;
      }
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
      aria-controls="language-panel"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="label()"
      [title]="label()"
      (click)="open.set(!open())"
    >
      <sfl-icon
        name="globe"
        [size]="18"
      />
      <span class="letters">{{ letters() }}</span>
    </button>
    @if (open()) {
      <div
        id="language-panel"
        class="panel"
      >
        <sfl-language-switch class="column" />
      </div>
    }
  `,
})
export class LanguageMenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger =
    viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly open = signal(false);
  protected readonly letters = computed(() => language().toUpperCase());
  /** The letters are in the name too: who speaks to the browser says what they see (WCAG 2.5.3) */
  protected readonly label = computed(
    () =>
      `${SHELL_TEXTS().language.name}: ${LANGUAGE_NAMES[language()]}, ${this.letters()}`,
  );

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
