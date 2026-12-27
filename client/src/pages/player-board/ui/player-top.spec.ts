import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PlayerTopComponent } from './player-top';

function render(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(PlayerTopComponent);
  fixture.componentRef.setInput('name', 'Jānis K.');
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-player-top: the ribbon of a person who died (S8.32)', () => {
  it.each([
    ['the photo', { src: 'https://example.com/x.png' }, 'sfl-avatar'],
    ['the letters', {}, 'sfl-avatar'],
    ['the shirt', { number: 7 }, '.shirt'],
  ])('stands at %s, not at the name', (_, inputs, place) => {
    const el = render({ ...inputs, deceased: true });
    expect(el.querySelectorAll('[data-memorial]')).toHaveLength(1);
    expect(el.querySelector(`${place} [data-memorial]`)).not.toBeNull();
  });

  it('a living player has none', () => {
    expect(render({ number: 7 }).querySelector('[data-memorial]')).toBeNull();
  });
});
