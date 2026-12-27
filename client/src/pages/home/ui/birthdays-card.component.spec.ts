import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ShownBirthdayDTO } from '@sfl/schemas';
import { type Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PlayersService } from '@entities/player';
import { FeatureState } from '@shared/config/feature-state';
import { BirthdaysCardComponent } from './birthdays-card.component';

function setup(answer: Observable<ShownBirthdayDTO[]>, signedIn = false) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: PlayersService, useValue: { birthdays: () => answer } },
    ],
  });
  const fixture = TestBed.createComponent(BirthdaysCardComponent);
  fixture.componentRef.setInput(
    'names',
    new Map([
      ['p1', { label: 'Falcon', link: ['/players', 'p1'] }],
      ['p2', { label: 'Owl', link: ['/players', 'p2'] }],
    ]),
  );
  fixture.componentRef.setInput('signedIn', signedIn);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { el, fixture, text: el.textContent!.replace(/\s+/g, ' ') };
}

describe('Birthdays on the home page (S10.180)', () => {
  it('greets on the day and lists the coming week', () => {
    const { el, text } = setup(
      of([
        { playerId: 'p1', on: '2026-12-25', inDays: 0, turns: 32 },
        { playerId: 'p2', on: '2026-12-28', inDays: 3 },
      ]),
    );
    expect(text).toContain('Happy birthday, Falcon!');
    expect(text).toContain('Turns 32 today');
    expect(text).toContain('Monday, 28 December 2026');
    expect(text).toContain('In 3 days');
    expect(text).not.toContain('turns');
    expect(el.querySelector('a[href="/players/p2"]')).not.toBeNull();
  });

  it('a day before it is tomorrow, with the age of who shows it', () => {
    const { text } = setup(
      of([{ playerId: 'p2', on: '2026-12-26', inDays: 1, turns: 40 }]),
    );
    expect(text).toContain('Tomorrow');
    expect(text).toContain('turns 40');
    expect(text).not.toContain('Happy birthday');
  });

  it('says so when nobody has one, and that is not a failure', () => {
    expect(setup(of([])).text).toContain('No birthdays in the coming week');
    TestBed.resetTestingModule();
    expect(setup(throwError(() => new Error('no'))).text).toContain(
      'Birthdays did not load',
    );
  });

  it('the way to the own birthday is for the signed-in', () => {
    expect(
      setup(of([]), true).el.querySelector('a[href="/profile"]'),
    ).not.toBeNull();
    TestBed.resetTestingModule();
    expect(setup(of([])).el.querySelector('a[href="/profile"]')).toBeNull();
  });

  it('a page that is off gets no link, the greeting stays', async () => {
    const { el, fixture } = setup(
      of([{ playerId: 'p1', on: '2026-12-25', inDays: 0 }]),
      true,
    );
    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_PAGE_PLAYER', 'FF_PUBLIC_PAGE_PROFILE'] }),
      'me',
    );
    await fixture.whenStable();
    expect(el.textContent).toContain('Happy birthday, Falcon!');
    expect(el.querySelector('a[href]')).toBeNull();
  });
});
