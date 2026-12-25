import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { NEVER, of, throwError, type Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarPageComponent } from './calendar.page';

type Week = { season: number; number: number; reason: string };

function open(skipped: (season: number) => Observable<Week[]>) {
  const service = {
    find: vi.fn<(q: { season: number }) => Observable<never>>(() => NEVER),
    skipped: vi.fn(skipped),
  };
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(CalendarPageComponent, {
    set: {
      providers: [GamesStore, { provide: GameService, useValue: service }],
    },
  });
  const fixture = TestBed.createComponent(CalendarPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const cell = (day: string) =>
    [...el.querySelectorAll('sfl-month .c')].find(
      c => c.textContent?.trim() === day,
    );
  return { fixture, el, service, cell };
}

const link = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('a')].find(a => a.textContent?.includes(text));
const button = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('button')].find(b => b.textContent?.includes(text));

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date(2026, 11, 25, 12),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Calendar: the subscription (S10.185)', () => {
  const none = () => of<Week[]>([]);

  it('opens the calendar of the device, Google Calendar and the next game', () => {
    const { el } = open(none);
    expect(link(el, 'Open in my calendar')?.href).toMatch(
      /^webcal:\/\/.+\/games\/calendar\.ics$/,
    );
    const google = new URL(link(el, 'Google Calendar')!.href);
    expect(google.origin).toBe('https://calendar.google.com');
    expect(google.searchParams.get('cid')).toMatch(
      /^webcal:\/\/.+\/games\/calendar\.ics$/,
    );
    expect(link(el, 'Add only the next game')?.href).toMatch(
      /^https?:\/\/.+\/games\/next\.ics$/,
    );
  });

  it('says where and when the games are, as the subscription does', () => {
    const { el } = open(none);
    expect(el.textContent).toContain('Dubulti, Jūrmala, Latvia');
    expect(el.textContent).toContain('Be there by 09:00');
    expect(el.textContent).toContain('starts at 09:30');
  });

  it('copies the address and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { el, fixture } = open(none);
    button(el, 'Copy the link')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith(
      expect.stringMatching(/^https?:\/\/.+\/games\/calendar\.ics$/),
    );
    expect(el.querySelector('[role=status]')?.textContent).toContain('Copied');
  });

  it('shows the address when the browser does not let it be copied', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
    });
    const { el, fixture } = open(none);
    button(el, 'Copy the link')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')?.textContent).toMatch(
      /by hand.*\/games\/calendar\.ics/s,
    );
  });
});

describe('Calendar: the month', () => {
  const storm = (season: number) =>
    of([{ season, number: 4, reason: 'Storm' }]);

  it('December belongs to the season that starts in it', () => {
    const { service } = open(storm);
    expect(service.find).toHaveBeenLastCalledWith({ season: 2027 });
    expect(service.skipped).toHaveBeenLastCalledWith(2027);
  });

  it('a skipped Saturday is crossed out with its reason, the next game is a week later', () => {
    const { el, cell, fixture } = open(storm);
    expect(cell('26')?.classList).toContain('skipped');
    expect(el.textContent).toContain('26 December 2026: no game. Storm');
    button(el, '›')?.click();
    fixture.detectChanges();
    expect(cell('2')?.classList).toContain('next');
    expect(cell('9')?.classList).toContain('planned');
    expect(el.textContent).not.toContain('Storm');
  });

  it('the month is there when the skipped weeks do not come', () => {
    const { cell } = open(() => throwError(() => new Error('down')));
    expect(cell('26')?.classList).toContain('next');
  });
});
