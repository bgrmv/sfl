import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';

interface ScrollBox {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}

/** Which sides of a box hide more content; a pixel of rounding is not content. */
export function scrollEdges(box: ScrollBox): { left: boolean; right: boolean } {
  const rest = box.scrollWidth - box.clientWidth - box.scrollLeft;
  return { left: box.scrollLeft > 1, right: rest > 1 };
}

/**
 * Marks a scrolling box with `edge-left` / `edge-right` while content hides on that side,
 * so the page can draw a shadow there: a wide table tells it scrolls (S10.30).
 */
@Directive({
  selector: '[sflScrollEdges]',
  exportAs: 'sflScrollEdges',
  host: {
    '[class.edge-left]': 'left()',
    '[class.edge-right]': 'right()',
    '(scroll)': 'measure()',
  },
})
export class ScrollEdgesDirective {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Something is hidden on the left: the box is scrolled sideways. */
  readonly left = signal(false);
  protected readonly right = signal(false);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      this.measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.el.nativeElement);
      const content = this.el.nativeElement.firstElementChild;
      if (content) observer.observe(content);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected measure() {
    const edges = scrollEdges(this.el.nativeElement);
    this.left.set(edges.left);
    this.right.set(edges.right);
  }
}

/**
 * Writes the height of the element to a CSS variable of the page (`--sfl-shell-top`), so
 * sticky blocks below it know where to stop and a box can fill the rest of the screen.
 */
@Directive({
  selector: '[sflHeightVar]',
  host: { '(sfl-measure)': 'measure()' },
})
export class HeightVarDirective {
  readonly sflHeightVar = input.required<string>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly root = document.documentElement;

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() =>
      this.root.style.removeProperty(this.sflHeightVar()),
    );
    afterNextRender(() => {
      this.measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(this.el.nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
  }

  protected measure() {
    this.root.style.setProperty(
      this.sflHeightVar(),
      `${this.el.nativeElement.offsetHeight}px`,
    );
  }
}
