import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  inject,
  output,
} from '@angular/core';

/**
 * Lifts an open tooltip to the top layer of the browser (S10.176): neither a scrolling box nor
 * a sticky cell of the next row covers it. Put it on an element with `position: fixed` that
 * exists only while the tooltip is open. A scroll of any box, or a new size of the window, moves
 * the anchor away: `moved` tells the owner to close.
 */
@Directive({
  selector: '[sflTopLayer]',
  host: { popover: 'manual' },
})
export class TopLayerDirective {
  readonly moved = output<void>();
  readonly escaped = output<void>();
  /** A press anywhere on the page, for a tip that a press outside closes. */
  readonly pressed = output<Event>();

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const listeners = new AbortController();
    const { signal } = listeners;
    inject(DestroyRef).onDestroy(() => listeners.abort());
    // A scroll does not bubble: the capture hears every box of the page
    document.addEventListener('scroll', () => this.moved.emit(), {
      signal,
      capture: true,
      passive: true,
    });
    document.addEventListener('pointerdown', e => this.pressed.emit(e), {
      signal,
      capture: true,
    });
    window.addEventListener('resize', () => this.moved.emit(), { signal });
    document.addEventListener(
      'keydown',
      e => {
        if (e.key === 'Escape') this.escaped.emit();
      },
      { signal },
    );
    // An old browser without popovers keeps the fixed element where it is
    afterNextRender(() => el.showPopover?.());
  }
}
