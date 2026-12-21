import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  METRICS,
  metricRule,
  type MetricKey,
} from '@shared/config/metric-catalog';
import { RatingSystemStore } from '@shared/store/rating-system.store';

let next = 0;

/**
 * The hint of a metric (S10.109): a small button with the icon of the metric; hover, focus
 * or a tap shows its name, what it is, the rule of the system chosen in the header and an
 * example, from the catalog. Escape or a second tap hides it. The button names the metric
 * for a screen reader and points at the text with `aria-describedby`.
 */
@Component({
  selector: 'sfl-metric-hint',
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
      min-width: 18px;
      height: 18px;
      padding: 0 3px;
      border: 1px solid var(--sfl-muted);
      border-radius: var(--sfl-radius-pill);
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    button:hover,
    button[aria-expanded='true'] {
      color: var(--sfl-text);
      border-color: var(--sfl-text);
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
    .name {
      font-weight: 700;
      display: block;
    }
    .rule,
    .example {
      display: block;
      margin-top: 4px;
    }
    .example {
      color: var(--sfl-muted);
    }
  `,
  template: `
    <button
      type="button"
      [attr.aria-label]="'About ' + info().name"
      [attr.aria-describedby]="id"
      [attr.aria-expanded]="open()"
      (click)="toggle($event)"
      (mouseenter)="hover.set(true); dismissed.set(false)"
      (mouseleave)="hover.set(false)"
      (focus)="focused.set(true); dismissed.set(false)"
      (blur)="focused.set(false); pinned.set(false)"
      (keydown.escape)="close()"
    >
      <span aria-hidden="true">{{ info().icon }}</span>
    </button>
    <span
      class="tip"
      role="tooltip"
      [id]="id"
      [hidden]="!open()"
    >
      <span class="name">{{ info().name }}</span>
      {{ info().description }}
      @if (rule()) {
        <span
          class="rule"
          data-rule
        >
          {{ rule() }}
        </span>
      }
      <span class="example">Example: {{ info().example }}</span>
    </span>
  `,
})
export class MetricHintComponent {
  readonly metric = input.required<MetricKey>();
  private readonly system = inject(RatingSystemStore).system;
  protected readonly id = `sfl-metric-hint-${++next}`;
  protected readonly info = computed(() => METRICS[this.metric()]);
  protected readonly rule = computed(() =>
    metricRule(this.metric(), this.system()),
  );
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  /** A tap pins the hint open: a phone has no hover. */
  protected readonly pinned = signal(false);
  /** Escape hides the hint until the next hover or focus. */
  protected readonly dismissed = signal(false);
  protected readonly open = computed(
    () =>
      !this.dismissed() && (this.pinned() || this.hover() || this.focused()),
  );

  protected toggle(event: Event) {
    // The hint often sits in a sortable header: a tap on it does not sort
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
