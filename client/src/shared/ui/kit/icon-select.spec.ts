import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { IconSelectComponent, type IconOption } from './icon-select';

const MEDALS: IconOption[] = [
  { value: '', label: 'No MVP', short: '—' },
  { value: '1', label: 'Gold', icon: 'medal-1', color: 'var(--sfl-gold)' },
  { value: '2', label: 'Silver', icon: 'medal-2', color: 'var(--sfl-silver)' },
];

function setup(value = '') {
  const fixture = TestBed.createComponent(IconSelectComponent);
  fixture.componentRef.setInput('options', MEDALS);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('label', 'MVP of Max');
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = () => el.querySelector<HTMLButtonElement>('button')!;
  const key = (k: string) => {
    button().dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true }),
    );
    fixture.detectChanges();
  };
  const options = () => [
    ...el.querySelectorAll<HTMLElement>('[role="option"]'),
  ];
  const picked: string[] = [];
  fixture.componentInstance.picked.subscribe(v => picked.push(v));
  return { fixture, el, button, key, options, picked };
}

describe('sfl-icon-select: a small select with icons (MVP medal, injury)', () => {
  it('shows the short text when empty and the icon of the chosen option', () => {
    expect(setup().button().textContent).toContain('—');
    const { button } = setup('1');
    expect(button().querySelector('sfl-icon')).not.toBeNull();
    expect(button().getAttribute('aria-label')).toBe('MVP of Max: Gold');
  });

  it('is a listbox button: arrows move, Enter picks, Escape closes', () => {
    const { key, options, picked, fixture, button } = setup();
    expect(button().getAttribute('aria-haspopup')).toBe('listbox');
    key('ArrowDown');
    expect(options().length).toBe(3);
    expect(options().every(o => o.getAttribute('title'))).toBe(true);
    key('ArrowDown');
    key('Enter');
    expect(picked).toEqual(['1']);
    expect(fixture.componentInstance.value()).toBe('1');
    expect(options().length).toBe(0);
    key('Enter');
    key('Escape');
    expect(options().length).toBe(0);
  });

  it('picks with a click and marks the chosen option', () => {
    const { button, options, picked, fixture } = setup('2');
    button().click();
    fixture.detectChanges();
    expect(options()[2].getAttribute('aria-selected')).toBe('true');
    options()[0].click();
    fixture.detectChanges();
    expect(picked).toEqual(['']);
  });
});
