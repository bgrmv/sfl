import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ShownBirthdayDTO } from '@sfl/schemas';
import { type Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { PlayersService } from '@entities/player';
import { FeatureState } from '@shared/config/feature-state';
import { BirthdaysCardComponent } from './birthdays-card.component';

interface Person {
  label: string;
  link: string[];
  letters: string;
}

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
    new Map<string, Person>([
      ['p1', { label: 'Falcon', link: ['/players', 'p1'], letters: 'FA' }],
      ['p2', { label: 'Owl', link: ['/players', 'p2'], letters: 'OW' }],
      ...Array.from({ length: 10 }, (_, i): [string, Person] => [
        `n${i}`,
        { label: `Bird ${i}`, link: ['/players', `n${i}`], letters: 'BI' },
      ]),
    ]),
  );
  fixture.componentRef.setInput('signedIn', signedIn);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return { el, fixture, text: el.textContent!.replace(/\s+/g, ' ') };
}

describe('Birthdays on the home page (S10.180)', () => {
  it('greets on the day and lists who is next with a picture instead of the date (S10.235)', () => {
    const { el, text } = setup(
      of([
        { playerId: 'p1', on: '2026-12-25', inDays: 0, turns: 32 },
        { playerId: 'p2', on: '2026-12-28', inDays: 3 },
      ]),
    );
    expect(text).toContain('Happy birthday, Falcon!');
    expect(text).toContain('Turns 32 today');
    expect(text).toContain('December');
    expect(text).not.toContain('28');
    expect(
      [...el.querySelectorAll('sfl-avatar')].map(a => a.textContent?.trim()),
    ).toEqual(['FA', 'OW']);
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

  it('goes by month, over the New Year too, and folds a long list (S10.235)', () => {
    const { el, fixture } = setup(
      of(
        Array.from({ length: 10 }, (_, i) => ({
          playerId: `n${i}`,
          on: i < 2 ? '2026-12-30' : i < 9 ? '2027-01-15' : '2027-03-01',
          inDays: 5 + i,
        })),
      ),
    );
    const titles = () =>
      [...el.querySelectorAll('h3')].map(h => h.textContent?.trim());
    const button = el.querySelector('button')!;
    expect(titles()).toEqual(['December', 'January']);
    expect(el.querySelectorAll('li')).toHaveLength(8);
    expect(button.textContent).toContain('Show all, 10');
    expect(button.getAttribute('aria-expanded')).toBe('false');

    button.click();
    fixture.detectChanges();
    expect(titles()).toEqual(['December', 'January', 'March']);
    expect(el.querySelectorAll('li')).toHaveLength(10);
    expect(button.textContent).toContain('Show fewer');
  });

  it('says so when nobody has one, and that is not a failure', () => {
    expect(setup(of([])).text).toContain('No birthdays in the coming months');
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
