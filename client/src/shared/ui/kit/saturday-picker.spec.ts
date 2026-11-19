import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SaturdayPickerComponent } from './saturday-picker';

@Component({
  imports: [SaturdayPickerComponent],
  template: `
    <sfl-saturday-picker [(value)]="value" />
  `,
})
class HostComponent {
  value = signal<Date | null>(new Date('2026-11-21T00:00:00.000Z'));
}

describe('sfl-saturday-picker', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const days = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.day')].filter(
        b => !b.classList.contains('blank'),
      );
    return { fixture, el, days, host: fixture.componentInstance };
  };

  it('shows the month of the value and enables only its Saturdays', () => {
    const { el, days } = setup();

    expect(el.querySelector('.title')?.textContent).toContain('November 2026');
    expect(days()).toHaveLength(30);
    const enabled = days().filter(b => !b.disabled);
    expect(enabled.map(b => b.textContent?.trim().split(/\s+/)[0])).toEqual([
      '7',
      '14',
      '21',
      '28',
    ]);
  });

  it('marks the chosen Saturday and shows its game number', () => {
    const { days } = setup();
    const chosen = days().find(b => b.getAttribute('aria-pressed') === 'true');

    expect(chosen?.textContent).toContain('21');
    expect(chosen?.querySelector('.wk')?.textContent?.trim()).toBe('51');
    expect(chosen?.getAttribute('aria-label')).toBe(
      'Saturday 21 November 2026, game 51 of season S26',
    );
  });

  it('underlines game 1 of a season: 5 December 2026 starts S27', () => {
    const { fixture, el, days } = setup();
    el.querySelector<HTMLButtonElement>(
      'button[aria-label="Next month"]',
    )!.click();
    fixture.detectChanges();

    const first = days().find(b => b.classList.contains('first'));
    expect(el.querySelector('.title')?.textContent).toContain('December 2026');
    expect(first?.textContent).toContain('5');
    expect(first?.querySelector('.wk')?.textContent?.trim()).toBe('1');
    expect(first?.getAttribute('aria-label')).toContain('season S27');
  });

  it('picking a Saturday writes it to the model as a UTC date', () => {
    const { fixture, days, host } = setup();
    days()
      .find(b => b.textContent?.trim().startsWith('28'))!
      .click();
    fixture.detectChanges();

    expect(host.value()?.toISOString()).toBe('2026-11-28T00:00:00.000Z');
  });

  it('other days cannot be pressed and say why', () => {
    const { days } = setup();
    const monday = days().find(b => b.textContent?.trim() === '23')!;

    expect(monday.disabled).toBe(true);
    expect(monday.getAttribute('aria-label')).toBe(
      '23 November 2026, not a game day',
    );
  });

  it('opens on the current month when there is no value', () => {
    const fixture = TestBed.createComponent(SaturdayPickerComponent);
    fixture.detectChanges();
    const title = (fixture.nativeElement as HTMLElement).querySelector(
      '.title',
    );
    const now = new Date();

    expect(title?.textContent).toContain(String(now.getUTCFullYear()));
  });
});
