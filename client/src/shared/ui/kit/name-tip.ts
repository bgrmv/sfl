import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { TopLayerDirective } from './top-layer';

/**
 * The name behind a picture that stands alone (S10.176): hover or a tap shows it to the right of
 * the picture; leaving, a tap there or elsewhere, Escape or a scroll hides it. For the eyes only: the name
 * itself must be in the page as text, so the tip takes no tab stop.
 */
@Component({
  selector: 'sfl-name-tip',
  imports: [TopLayerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(pointerenter)': 'enter($event)',
    '(pointerleave)': 'leave($event)',
    '(click)': 'tap()',
  },
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }
    /* The transparent padding bridges the gap: the pointer can move onto the tip */
    .tip {
      position: fixed;
      inset: auto;
      z-index: 1000;
      margin: 0;
      padding: 0 0 0 6px;
      border: 0;
      background: none;
      overflow: visible;
      width: max-content;
      max-width: min(320px, 70vw);
      transform: translateY(-50%);
    }
    .box {
      display: block;
      padding: 8px 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) / 1.4 var(--sfl-font-body);
      text-align: left;
    }
  `,
  template: `
    <ng-content />
    @if (shown()) {
      <span
        sflTopLayer
        class="tip"
        role="tooltip"
        [style.top.px]="at().top"
        [style.left.px]="at().left"
        (moved)="open.set(false)"
        (escaped)="open.set(false)"
        (pressed)="outside($event)"
      >
        <span class="box">{{ text() }}</span>
      </span>
    }
  `,
})
export class NameTipComponent {
  readonly text = input.required<string>();
  /** The name is in sight beside the picture: nothing to add. */
  readonly off = input(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);
  private hovered = false;
  protected readonly at = signal({ top: 0, left: 0 });
  protected readonly shown = computed(() => this.open() && !this.off());

  /**
   * Only a mouse hovers. After a tap the browser reports a hover that ends by itself, and the
   * tip would vanish at once: a finger goes by `tap`.
   */
  protected enter(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    this.hovered = true;
    this.show();
  }

  protected leave(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    this.hovered = false;
    this.open.set(false);
  }

  protected tap() {
    if (this.hovered) return;
    if (this.open()) this.open.set(false);
    else this.show();
  }

  protected outside(event: Event) {
    if (!this.host.nativeElement.contains(event.target as Node))
      this.open.set(false);
  }

  private show() {
    this.place();
    this.open.set(true);
  }

  private place() {
    const r = this.host.nativeElement.getBoundingClientRect();
    this.at.set({ top: r.top + r.height / 2, left: r.right });
  }
}
