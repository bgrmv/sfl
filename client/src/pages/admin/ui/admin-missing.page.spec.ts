import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MissingGamesStore, SeasonStore } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { describe, expect, it } from 'vitest';
import { AdminMissingPageComponent } from './admin-missing.page';

function setup(
  seasons: { season: number; numbers: number[] }[],
  loaded = true,
  loading = false,
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: MissingGamesStore,
        useValue: {
          seasons: signal(seasons),
          loaded: signal(loaded),
          loading: signal(loading),
        },
      },
      { provide: AuthService, useValue: { can: () => true } },
    ],
  });
  TestBed.inject(SeasonStore).select(2027);
  const fixture = TestBed.createComponent(AdminMissingPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AdminMissingPageComponent', () => {
  it('lists the working season only (S10.103), the dates newest first, each date opens the wizard with its day', () => {
    const el = setup([
      { season: 2024, numbers: [2, 1] },
      { season: 2027, numbers: [2, 1] },
    ]);
    const titles = [...el.querySelectorAll('summary')].map(s =>
      s.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(titles).toEqual(['S26/27 2 games']);
    expect(el.querySelector('details')?.open).toBe(true);

    const first = el.querySelector('details ul a')!;
    // S27 game 2 is Saturday 12 December 2026
    expect(first.getAttribute('aria-label')).toBe('Game 2, 12 Dec 2026');
    expect(first.getAttribute('href')).toBe('/admin/wizard?date=2026-12-12');
  });

  it('another season missing Saturdays does not fill the working one', () => {
    const el = setup([{ season: 2024, numbers: [1] }]);
    expect(el.querySelector('details')).toBeNull();
    expect(el.textContent).toContain('Every Saturday of S26/27');
  });

  it('says so when nothing is missing', () => {
    expect(setup([]).textContent).toContain('Nothing is missing');
  });

  it('while the Saturdays are asked again, the page waits with a loading state, the old list hidden', () => {
    const el = setup([{ season: 2027, numbers: [2, 1] }], true, true);

    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();
    expect(el.querySelector('details')).toBeNull();
  });
});
