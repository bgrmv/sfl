import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Preferences } from '@sfl/schemas';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpService } from '@shared/api/http.service';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { openingSeason, PreferencesStore } from './preferences.store';
import { RATING_SYSTEM_KEY, RatingSystemStore } from './rating-system.store';

function setup(preferences: Preferences | null, enabled = true) {
  const user = signal(
    preferences && { id: 'u1', roles: ['USER'], preferences },
  );
  const patch = vi.fn<(url: string, input: object) => Observable<unknown>>(() =>
    of({}),
  );
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { user } },
      { provide: HttpService, useValue: { patch } },
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_PUBLIC_PROFILE_PREFERENCES: {
            ...FEATURES.FF_PUBLIC_PROFILE_PREFERENCES,
            enabled,
          },
        },
      },
    ],
  });
  return { store: TestBed.inject(PreferencesStore), user, patch };
}

describe('the season a page opens with (S10.169)', () => {
  const keys = ['2027', '2026', 'all'];
  it.each([
    [{}, '2027'],
    [{ season: 'current' }, '2027'],
    [{ season: 'career' }, 'all'],
    [{ season: 'last', lastSeason: 2026 }, '2026'],
    [{ season: 'last' }, '2027'],
    [{ season: 'last', lastSeason: 2012 }, '2027'],
    // Remembered, but not asked for
    [{ lastSeason: 2026 }, '2027'],
  ] as [Preferences, string][])('%j opens %s', (preferences, key) => {
    expect(openingSeason(preferences, keys)).toBe(key);
  });

  it('a page without the career opens its own default', () => {
    expect(openingSeason({ season: 'career' }, ['2027', '2026'])).toBe('2027');
  });
});

describe('PreferencesStore', () => {
  it('a guest and a closed feature have none', () => {
    expect(setup(null).store.current()).toEqual({});
    TestBed.resetTestingModule();
    expect(setup({ view: 'cards' }, false).store.current()).toEqual({});
  });

  it('a view that is not chosen is the one of the page', () => {
    expect(setup({}).store.view('cards')).toBe('cards');
    TestBed.resetTestingModule();
    expect(setup({ view: 'table' }).store.view('cards')).toBe('table');
  });

  it('a change is seen at once and the answer of the server replaces it', () => {
    const { store, patch } = setup({ values: 'game', season: 'last' });
    const answer = new Subject<unknown>();
    patch.mockReturnValue(answer);
    store.save({ view: 'cards', season: null }).subscribe();
    expect(patch).toHaveBeenCalledWith('me/preferences', {
      view: 'cards',
      season: null,
    });
    expect(store.current()).toEqual({ values: 'game', view: 'cards' });
    answer.next({ view: 'cards' });
    expect(store.current()).toEqual({ view: 'cards' });
  });

  it('a refused change is taken back', () => {
    const { store, patch } = setup({ view: 'table' });
    patch.mockReturnValue(throwError(() => new Error('no')));
    const error = vi.fn();
    store.save({ view: 'cards' }).subscribe({ error });
    expect(error).toHaveBeenCalled();
    expect(store.current()).toEqual({ view: 'table' });
  });

  it('the opened season is kept only for who opens with the last one', () => {
    const { store, patch } = setup({});
    store.opened('2026');
    expect(patch).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const last = setup({ season: 'last', lastSeason: 2025 });
    last.patch.mockReturnValue(of({ season: 'last', lastSeason: 2026 }));
    last.store.opened('all');
    last.store.opened(2025);
    expect(last.patch).not.toHaveBeenCalled();
    last.store.opened('2026');
    expect(last.patch).toHaveBeenCalledWith('me/preferences', {
      lastSeason: 2026,
    });
  });

  it('another person brings the own preferences', () => {
    const { store, user } = setup({ view: 'cards' });
    expect(store.current()).toEqual({ view: 'cards' });
    user.set(null);
    expect(store.current()).toEqual({});
  });
});

describe('the scoring system of the account (S10.169)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('the account wins over the browser; an empty account leaves it to the browser', () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    setup({ system: 'Ancient' });
    expect(TestBed.inject(RatingSystemStore).system()).toBe('Ancient');
    TestBed.resetTestingModule();
    setup({});
    expect(TestBed.inject(RatingSystemStore).system()).toBe('Positional');
  });

  it('a choice goes to the account and to the browser', () => {
    const { patch } = setup({ system: 'Ancient' });
    patch.mockReturnValue(of({ system: 'Positional' }));
    const store = TestBed.inject(RatingSystemStore);
    store.choose('Positional');
    expect(store.system()).toBe('Positional');
    expect(patch).toHaveBeenCalledWith('me/preferences', {
      system: 'Positional',
    });
    expect(localStorage.getItem(RATING_SYSTEM_KEY)).toBe('Positional');
  });

  it('a guest writes to the browser alone', () => {
    const { patch } = setup(null);
    TestBed.inject(RatingSystemStore).choose('Positional');
    expect(patch).not.toHaveBeenCalled();
    expect(TestBed.inject(RatingSystemStore).system()).toBe('Positional');
  });
});
