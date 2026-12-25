import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FeatureService } from './feature';
import { TopLayerDirective } from './top-layer';

let next = 0;

/**
 * A shown name with the tooltip `Ivan «Vanya» Petrov`, the nickname in gold (S10.154). Hover,
 * focus or a tap shows it, Escape, a second tap or a scroll hides it. The visible text is the
 * projected content, by default `Ivan Petrov`. The tooltip is in the top layer, so a table
 * that scrolls does not cut it and the next row does not cover it (S10.176). Inside a link or a button pass `[focusable]="false"`.
 */
@Component({
  selector: 'sfl-person-name',
  imports: [TopLayerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(mouseenter)': 'show("hover")',
    '(mouseleave)': 'hover.set(false)',
    '(focusin)': 'show("focus")',
    '(focusout)': 'focused.set(false); pinned.set(false)',
    '(keydown.escape)': 'escape($event)',
    '(click)': 'toggle()',
  },
  styles: `
    :host {
      position: relative;
      display: inline;
    }
    .who {
      border-radius: var(--sfl-radius);
    }
    .who.has-tip {
      cursor: help;
      text-decoration: underline dotted
        color-mix(in srgb, currentColor 40%, transparent);
      text-underline-offset: 3px;
    }
    .who:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    /* The transparent top padding bridges the gap: the pointer can move onto the tip */
    .tip {
      position: fixed;
      inset: auto;
      z-index: 1000;
      margin: 0;
      padding: 6px 0 0;
      border: 0;
      background: none;
      overflow: visible;
      transform: translateX(-50%);
      width: max-content;
      max-width: min(320px, 90vw);
      pointer-events: auto;
    }
    .box {
      display: block;
      padding: 8px 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
      color: var(--sfl-text);
      font-size: var(--sfl-fs-sm);
      font-weight: 500;
      line-height: 1.4;
      letter-spacing: 0;
      text-transform: none;
      text-align: center;
      white-space: normal;
    }
    .nick {
      color: var(--sfl-gold);
      font-weight: 700;
    }
    .q {
      color: color-mix(in srgb, var(--sfl-gold) 70%, transparent);
    }
  `,
  template: `
    <span
      class="who"
      [class.has-tip]="hasTip()"
      [attr.tabindex]="hasTip() && focusable() ? 0 : null"
      [attr.aria-describedby]="open() ? id : null"
    >
      <ng-content>{{ plain() }}</ng-content>
    </span>
    @if (open()) {
      <span
        sflTopLayer
        class="tip"
        role="tooltip"
        [id]="id"
        [style.top.px]="at().top"
        [style.left.px]="at().left"
        (moved)="close()"
      >
        <span class="box">
          @if (name()) {
            {{ name() }}
          }
          <span class="q">«</span>
          <b class="nick">{{ nickname() }}</b>
          <span class="q">»</span>
          @if (surname()) {
            {{ surname() }}
          }
        </span>
      </span>
    }
  `,
})
export class PersonNameComponent {
  readonly name = input('');
  readonly nickname = input('');
  readonly surname = input('');
  /** A tab stop of its own; off inside a link or a button that already takes the focus. */
  readonly focusable = input(true);

  private readonly features = inject(FeatureService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `sfl-person-name-${++next}`;
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  protected readonly pinned = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly at = signal({ top: 0, left: 0 });

  protected readonly plain = computed(() =>
    [this.name(), this.surname()]
      .map(x => x?.trim())
      .filter(Boolean)
      .join(' '),
  );
  protected readonly hasTip = computed(
    () =>
      this.features.isOn('FF_DESIGN_PERSON_NAME_TIP') &&
      !!this.nickname()?.trim() &&
      !!this.plain(),
  );
  protected readonly open = computed(
    () =>
      this.hasTip() &&
      !this.dismissed() &&
      (this.pinned() || this.hover() || this.focused()),
  );

  protected show(how: 'hover' | 'focus') {
    if (!this.hasTip()) return;
    this.place();
    this.dismissed.set(false);
    (how === 'hover' ? this.hover : this.focused).set(true);
  }

  protected toggle() {
    if (!this.hasTip()) return;
    this.place();
    const pin = !this.pinned();
    this.pinned.set(pin);
    this.dismissed.set(!pin);
  }

  /** Escape hides an open tip and goes no further: a menu around it stays open. */
  protected escape(event: Event) {
    if (!this.open()) return;
    event.stopPropagation();
    this.close();
  }

  protected close() {
    this.pinned.set(false);
    this.dismissed.set(true);
  }

  /** Under the name, centred, kept inside the viewport. */
  private place() {
    const r = this.host.nativeElement.getBoundingClientRect();
    const vw = globalThis.innerWidth || 0;
    const half = Math.min(160, vw * 0.45);
    const centre = r.left + r.width / 2;
    const left = vw
      ? Math.min(Math.max(centre, half + 8), vw - half - 8)
      : centre;
    this.at.set({ top: r.bottom, left });
  }
}
