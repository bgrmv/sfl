import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { IconComponent } from './icon';

let next = 0;

/**
 * A long explanation behind a small «i» beside a short label (S10.30): hover, focus or a tap
 * shows it, Escape or a second tap hides it. The look and the behaviour of `sfl-metric-hint`,
 * for words that are not a metric of the catalog.
 */
@Component({
  selector: 'sfl-info-tip',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      vertical-align: middle;
      text-transform: none;
      letter-spacing: 0;
      font-weight: 400;
    }
    button {
      all: unset;
      cursor: help;
      box-sizing: border-box;
      /* 24px to hit (WCAG 2.5.8), 20px in the line of the text */
      min-width: 24px;
      height: 24px;
      margin: -2px;
      padding: 0 2px;
      border-radius: var(--sfl-radius);
      color: var(--sfl-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    button:hover,
    button[aria-expanded='true'] {
      color: var(--sfl-text);
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .tip {
      position: absolute;
      z-index: 20;
      top: calc(100% + 6px);
      left: 50%;
      transform: translateX(-50%);
      width: max-content;
      max-width: min(280px, 80vw);
      padding: 10px 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      color: var(--sfl-text);
      font-size: var(--sfl-fs-xs);
      line-height: 1.4;
      text-align: left;
      white-space: normal;
    }
    .tip[hidden] {
      display: none;
    }
  `,
  template: `
    <button
      type="button"
      [attr.aria-label]="label()"
      [attr.aria-describedby]="id"
      [attr.aria-expanded]="open()"
      (click)="toggle($event)"
      (mouseenter)="hover.set(true); dismissed.set(false)"
      (mouseleave)="hover.set(false)"
      (focus)="focused.set(true); dismissed.set(false)"
      (blur)="focused.set(false); pinned.set(false)"
      (keydown.escape)="close()"
    >
      <sfl-icon
        aria-hidden="true"
        name="info"
        [size]="16"
      />
    </button>
    <span
      class="tip"
      role="tooltip"
      [id]="id"
      [hidden]="!open()"
    >
      <ng-content />
    </span>
  `,
})
export class InfoTipComponent {
  /** What the button says to a screen reader: `About per game`. */
  readonly label = input.required<string>();
  protected readonly id = `sfl-info-tip-${++next}`;
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  protected readonly pinned = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly open = computed(
    () =>
      !this.dismissed() && (this.pinned() || this.hover() || this.focused()),
  );

  protected toggle(event: Event) {
    // A tip inside a label must not tick its box
    event.preventDefault();
    event.stopPropagation();
    this.dismissed.set(false);
    this.pinned.update(v => !v);
    if (!this.pinned()) this.dismissed.set(true);
  }

  protected close() {
    this.pinned.set(false);
    this.dismissed.set(true);
  }
}
