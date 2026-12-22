import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { InfoTipComponent } from './info-tip';

@Component({
  imports: [InfoTipComponent],
  template: `
    <label>
      <input type="checkbox" />
      Per game
      <sfl-info-tip label="About per game">
        Every number divided by the games.
      </sfl-info-tip>
    </label>
  `,
})
class HostComponent {}

const render = () => {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = el.querySelector('sfl-info-tip button') as HTMLButtonElement;
  const tip = el.querySelector('[role="tooltip"]') as HTMLElement;
  const act = (event: Event) => {
    button.dispatchEvent(event);
    fixture.detectChanges();
  };
  return { el, button, tip, act };
};

describe('InfoTipComponent (S10.30)', () => {
  it('names itself for a screen reader and points at its text, hidden at first', () => {
    const { button, tip } = render();
    expect(button.getAttribute('aria-label')).toBe('About per game');
    expect(button.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.textContent).toContain('Every number divided by the games.');
    expect(tip.hidden).toBe(true);
  });

  it('hover and focus show it, Escape hides it', () => {
    const { tip, act } = render();
    act(new Event('mouseenter'));
    expect(tip.hidden).toBe(false);
    act(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip.hidden).toBe(true);
    act(new Event('focus'));
    expect(tip.hidden).toBe(false);
  });

  it('a tap pins it without ticking the box of its label', () => {
    const { el, button, tip } = render();
    button.click();
    TestBed.tick();
    expect(tip.hidden).toBe(false);
    expect(el.querySelector<HTMLInputElement>('input')!.checked).toBe(false);
  });
});
