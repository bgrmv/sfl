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
      'Saturday 21 November 2026, game 51 of season S25/26',
    );
  });

  it('underlines game 1 of a season: 5 December 2026 starts S26/27', () => {
    const { fixture, el, days } = setup();
    el.querySelector<HTMLButtonElement>(
      'button[aria-label="Next month"]',
    )!.click();
    fixture.detectChanges();

    const first = days().find(b => b.classList.contains('first'));
    expect(el.querySelector('.title')?.textContent).toContain('December 2026');
    expect(first?.textContent).toContain('5');
    expect(first?.querySelector('.wk')?.textContent?.trim()).toBe('1');
    expect(first?.getAttribute('aria-label')).toContain('season S26/27');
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

  it('a Saturday with a game already saved cannot be pressed and says so', () => {
    @Component({
      imports: [SaturdayPickerComponent],
      template: `
        <sfl-saturday-picker
          [(value)]="value"
          [taken]="taken"
        />
      `,
    })
    class TakenHostComponent {
      value = signal<Date | null>(new Date('2026-11-21T00:00:00.000Z'));
      taken = [Date.UTC(2026, 10, 14), Date.UTC(2026, 10, 21)];
    }
    const fixture = TestBed.createComponent(TakenHostComponent);
    fixture.detectChanges();
    const days = [
      ...(
        fixture.nativeElement as HTMLElement
      ).querySelectorAll<HTMLButtonElement>('.day'),
    ];
    const day = (n: string) =>
      days.find(b => b.textContent?.trim().split(/\s+/)[0] === n)!;

    expect(day('14').disabled).toBe(true);
    expect(day('14').classList).toContain('taken');
    expect(day('14').getAttribute('aria-label')).toBe(
      'Saturday 14 November 2026, game 50 of season S25/26 is already saved',
    );
    // The chosen day stays pressed even if it is in the list: it is the game itself
    expect(day('21').disabled).toBe(false);
    expect(day('28').disabled).toBe(false);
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

@Component({
  imports: [SaturdayPickerComponent],
  template: `
    <sfl-saturday-picker
      [(value)]="value"
      [season]="2027"
    />
  `,
})
class SeasonHostComponent {
  value = signal<Date | null>(new Date('2026-12-05T00:00:00.000Z'));
}

describe('sfl-saturday-picker held to a season (S10.103)', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(SeasonHostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const nav = (label: string) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    const enabled = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.day')]
        .filter(b => !b.disabled)
        .map(b => b.textContent?.trim().split(/\s+/)[0]);
    return { fixture, el, nav, enabled };
  };

  it('December 2026 is the first month of S26/27: Saturdays from 5 December, no way back', () => {
    const { el, nav, enabled } = setup();

    expect(el.querySelector('.title')?.textContent).toContain('December 2026');
    expect(enabled()).toEqual(['5', '12', '19', '26']);
    expect(nav('Previous month').disabled).toBe(true);
    expect(nav('Next month').disabled).toBe(false);
  });

  it('the last month ends with the last Saturday of the season, the next season is off', () => {
    const { fixture, el, nav, enabled } = setup();

    for (let i = 0; i < 11; i++) {
      nav('Next month').click();
      fixture.detectChanges();
    }
    expect(el.querySelector('.title')?.textContent).toContain('November 2027');
    expect(nav('Next month').disabled).toBe(true);
    expect(enabled()).toEqual(['6', '13', '20', '27']);

    nav('Next month').click();
    fixture.detectChanges();
    expect(el.querySelector('.title')?.textContent).toContain('November 2027');
  });
});

describe('sfl-saturday-picker for a friendly game (S10.231)', () => {
  it('opens the days of the season, not the Saturdays', () => {
    const fixture = TestBed.createComponent(SaturdayPickerComponent);
    const picked: (Date | null)[] = [];
    fixture.componentInstance.value.subscribe(d => picked.push(d));
    fixture.componentRef.setInput(
      'value',
      new Date('2026-12-31T00:00:00.000Z'),
    );
    fixture.componentRef.setInput('friendly', true);
    fixture.componentRef.setInput('season', 2027);
    fixture.detectChanges();
    const days = () =>
      [
        ...(
          fixture.nativeElement as HTMLElement
        ).querySelectorAll<HTMLButtonElement>('.day'),
      ].filter(b => !b.classList.contains('blank'));
    // 5 December is the first day of the season S26/27; its four Saturdays are closed
    expect(days().filter(b => !b.disabled)).toHaveLength(23);
    const saturday = days()[25];
    expect(saturday.disabled).toBe(true);
    expect(saturday.classList).toContain('closed');
    expect(saturday.classList).not.toContain('sat');
    expect(saturday.getAttribute('aria-label')).toContain('closed');
    days()[29].click();
    expect(picked.at(-1)?.toISOString()).toBe('2026-12-30T00:00:00.000Z');
  });
});
