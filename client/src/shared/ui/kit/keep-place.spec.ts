import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { KeepPlaceDirective } from './keep-place';

@Component({
  imports: [KeepPlaceDirective],
  template: `
    <section [sflKeepPlace]="items()">
      <h2>Queue</h2>
      @if (items().length) {
        <ul>
          @for (i of items(); track i) {
            <li data-row>
              {{ i }}
              <button type="button">Done</button>
            </li>
          }
        </ul>
      }
    </section>
    <button
      id="other"
      type="button"
    >
      Other
    </button>
  `,
})
class HostComponent {
  readonly items = signal(['a', 'b', 'c']);
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  const el = fixture.nativeElement as HTMLElement;
  document.body.append(el);
  fixture.detectChanges();
  const rows = () => [...el.querySelectorAll<HTMLElement>('li')];
  return {
    el,
    rows,
    on: (row: number) => rows()[row].querySelector('button')!.focus(),
    show: (...items: string[]) => {
      fixture.componentInstance.items.set(items);
      fixture.detectChanges();
    },
  };
}

describe('sflKeepPlace: the focus stays in a list whose row left (S11.15)', () => {
  it('goes to the row that took the place, from the last row to the new last one', () => {
    const { rows, on, show } = setup();

    on(1);
    show('a', 'c');
    expect(document.activeElement).toBe(rows()[1]);
    expect(rows()[1].textContent).toContain('c');

    // The focus is on the row itself now: the next action keeps the place too
    on(1);
    show('a');
    expect(document.activeElement).toBe(rows()[0]);
  });

  it('goes to the heading when the list is empty', () => {
    const { el, on, show } = setup();
    on(0);
    show();
    expect(document.activeElement).toBe(el.querySelector('h2'));
  });

  it('counts the place anew when a row above has left', () => {
    const { rows, on, show } = setup();
    on(1);
    show('b', 'c');
    show('c', 'd');
    expect(document.activeElement).toBe(rows()[0]);
  });

  it('leaves the focus alone when it is elsewhere', () => {
    const { el, on, show } = setup();
    const other = el.querySelector<HTMLElement>('#other')!;
    on(0);
    other.focus();
    show('b', 'c');
    expect(document.activeElement).toBe(other);
  });

  it('takes no focus when nobody was in the list', () => {
    const { show } = setup();
    (document.activeElement as HTMLElement | null)?.blur();
    show('b');
    expect(document.activeElement).toBe(document.body);
  });
});
