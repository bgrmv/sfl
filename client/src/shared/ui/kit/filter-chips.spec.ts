import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FilterChipsComponent } from './filter-chips';

function setup() {
  const fixture = TestBed.createComponent(FilterChipsComponent);
  fixture.componentRef.setInput('filters', [
    { key: 'active', label: 'Active' },
  ]);
  fixture.detectChanges();
  const [name, op] = (
    fixture.nativeElement as HTMLElement
  ).querySelectorAll<HTMLButtonElement>('button');
  const press = (b: HTMLButtonElement) => {
    b.click();
    fixture.detectChanges();
  };
  return { chips: fixture.componentInstance, name, op, press };
}

describe('sfl-filter-chips (S10.83)', () => {
  it('is off at first; the name turns it on and off and keeps "is not"', () => {
    const { chips, name, op, press } = setup();
    expect(name.getAttribute('aria-pressed')).toBe('false');
    expect(op.textContent?.trim()).toBe('is');
    press(op);
    press(name);
    expect(chips.state()).toEqual({ active: { on: false, op: 'isNot' } });
    press(name);
    expect(name.getAttribute('aria-pressed')).toBe('true');
    expect(op.textContent?.trim()).toBe('is not');
  });

  it('the word beside the name turns the chip on: a press always does something', () => {
    const { chips, op, press } = setup();
    press(op);
    expect(chips.state()).toEqual({ active: { on: true, op: 'isNot' } });
  });
});
