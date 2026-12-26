import {
  afterRenderEffect,
  Directive,
  DOCUMENT,
  ElementRef,
  inject,
  input,
} from '@angular/core';

/**
 * A list whose rows leave after an action (S11.15): the browser drops the focus with the row, and
 * the next Tab starts the page anew. Here it goes to the row that took the place, from the last
 * row to the new last one, from an empty list to the heading. Put it on the block that has both
 * the heading and the list; the rows are marked `data-row`.
 */
@Directive({
  selector: '[sflKeepPlace]',
  host: { '(focusin)': 'remember($event.target)' },
})
export class KeepPlaceDirective {
  /** The items of the list: a change of them is when a row may have left. */
  readonly items = input.required<readonly unknown[]>({
    alias: 'sflKeepPlace',
  });

  private readonly document = inject(DOCUMENT);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  /** Where the focus was last in the list. */
  private place: { row: Element; index: number } | null = null;

  constructor() {
    afterRenderEffect({
      write: () => {
        this.items();
        this.keep();
      },
    });
  }

  protected remember(target: EventTarget | null) {
    const row = (target as Element | null)?.closest('[data-row]');
    this.place = row ? { row, index: this.rows().indexOf(row) } : null;
  }

  private rows(): Element[] {
    return [...this.host.querySelectorAll('[data-row]')];
  }

  private keep() {
    const place = this.place;
    if (!place) return;
    const rows = this.rows();
    if (place.row.isConnected) {
      place.index = rows.indexOf(place.row);
      return;
    }
    this.place = null;
    const active = this.document.activeElement;
    // The person went on to something else meanwhile
    if (active && active !== this.document.body) return;
    const next =
      rows[Math.min(place.index, rows.length - 1)] ??
      this.host.querySelector('h1, h2, h3');
    if (!(next instanceof HTMLElement)) return;
    next.tabIndex = -1;
    next.focus();
  }
}
