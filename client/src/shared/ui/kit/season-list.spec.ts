import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SeasonListComponent } from './season-list';

function setup(value: number | null = 2026) {
  const fixture = TestBed.createComponent(SeasonListComponent);
  fixture.componentRef.setInput('seasons', [2027, 2026, 2025, 2011]);
  fixture.componentRef.setInput('value', value);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const options = () => [
    ...el.querySelectorAll<HTMLButtonElement>('[role="option"]'),
  ];
  return { fixture, el, options };
}

describe('sfl-season-list (S10.82)', () => {
  it('lists the seasons in the given order, named by the year they end', () => {
    const labels = setup()
      .options()
      .map(o => o.querySelector('strong')!.textContent);
    expect(labels).toEqual(['S26/27', 'S25/26', 'S24/25', 'S10/11']);
  });

  it('shows the dates of the season and the number of games', () => {
    const s26 = setup().options()[1].textContent!;
    expect(s26).toContain('6 December 2025');
    expect(s26).toContain('28 November 2026');
    expect(s26).toContain('52 games');
  });

  it('marks the chosen season and picks another with a press', () => {
    const { options, fixture } = setup();
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
    expect(options()[0].getAttribute('aria-selected')).toBe('false');
    options()[2].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.value()).toBe(2025);
  });

  it('has no chosen row for an empty value', () => {
    expect(
      setup(null)
        .options()
        .every(o => o.getAttribute('aria-selected') === 'false'),
    ).toBe(true);
  });
});
