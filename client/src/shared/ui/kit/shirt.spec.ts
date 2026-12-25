import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ShirtComponent } from './shirt';

function render(inputs: Record<string, unknown>) {
  const fixture = TestBed.createComponent(ShirtComponent);
  for (const [k, v] of Object.entries({ color: 'red', ...inputs }))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-shirt (S10.182)', () => {
  it('shows the number on the colour of the team, silent for a screen reader', () => {
    const el = render({ number: 65 });
    expect(el.querySelector('text')?.textContent?.trim()).toBe('65');
    expect(el.querySelector('path')?.style.fill).toBe('red');
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('named: the number is read aloud', () => {
    const el = render({ number: 65, named: true });
    expect(el.getAttribute('aria-hidden')).toBeNull();
    expect(el.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Number 65',
    );
  });

  it('a player without a number has a plain shirt', () => {
    const el = render({ number: null, named: true });
    expect(el.querySelector('text')).toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the colours of the dark theme on a light page (S10.50)', () => {
    expect(render({}).querySelector('svg')?.getAttribute('data-theme')).toBe(
      'dark',
    );
  });
});
