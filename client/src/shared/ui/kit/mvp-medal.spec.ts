import { TestBed } from '@angular/core/testing';
import type { MvpPlace } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { MvpMedalComponent } from './mvp-medal';

function render(place: MvpPlace, decorative = false) {
  const fixture = TestBed.createComponent(MvpMedalComponent);
  fixture.componentRef.setInput('place', place);
  fixture.componentRef.setInput('decorative', decorative);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-mvp-medal (S10.178)', () => {
  it.each([
    [1, 'gold', 'Gold MVP'],
    [2, 'silver', 'Silver MVP'],
    [3, 'bronze', 'Bronze MVP'],
  ] as const)('place %i is %s with its number', (place, token, name) => {
    const el = render(place);
    expect(el.style.color).toBe(`var(--sfl-${token})`);
    expect(el.querySelector('text')?.textContent).toBe(String(place));
    expect(el.getAttribute('role')).toBe('img');
    expect(el.getAttribute('aria-label')).toBe(name);
  });

  it('has an outline and a hatched field', () => {
    const el = render(3);
    expect(el.querySelector('[data-outline]')).not.toBeNull();
    expect(el.querySelector('[data-hatch]')).not.toBeNull();
  });

  it('next to its written name it says nothing to a screen reader', () => {
    const el = render(3, true);
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.getAttribute('role')).toBeNull();
  });
});
