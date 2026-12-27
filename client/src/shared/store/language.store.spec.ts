import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Preferences } from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureState } from '@shared/config/feature-state';
import { language, showLanguage } from '@shared/i18n/language';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_KEY, LanguageStore } from './language.store';
import { Router } from '@angular/router';

function setup({
  on = true,
  browser = ['ru-RU'],
  preferences = null as Preferences | null,
} = {}) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: {
          user: signal(
            preferences && { id: 'u1', roles: ['USER'], preferences },
          ),
        },
      },
      { provide: HttpService, useValue: { patch } },
    ],
  });
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(browser);
  TestBed.inject(FeatureState).follow(
    of(
      on
        ? { on: ['FF_PUBLIC_SHELL_LANGUAGE'], off: [] }
        : { on: [], off: ['FF_PUBLIC_SHELL_LANGUAGE'] },
    ),
    'guest',
  );
  return TestBed.inject(LanguageStore);
}
const patch = vi.fn((_url: string, input: object) => of(input));
const page = () => document.documentElement.lang;

describe('LanguageStore (S10.202)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    patch.mockClear();
    vi.restoreAllMocks();
    showLanguage('en');
    document.documentElement.lang = 'en';
  });

  it('speaks the language of the browser, and the page says so', async () => {
    await setup().ready();
    expect(language()).toBe('ru');
    expect(page()).toBe('ru');
    expect(SHELL_TEXTS().menu.pages['/games']).toBe('Матчи');
  });

  it('while the flag is off everybody reads English', async () => {
    await setup({ on: false }).ready();
    expect(language()).toBe('en');
    expect(page()).toBe('en');
  });

  it('the admin area is in English, the way back returns the language (S10.204)', async () => {
    const store = setup();
    TestBed.inject(Router).resetConfig([
      { path: 'admin/users', children: [] },
      { path: 'home', children: [] },
    ]);
    await store.ready();
    expect(language()).toBe('ru');
    await TestBed.inject(Router).navigateByUrl('/admin/users');
    await vi.waitFor(() => expect(language()).toBe('en'));
    expect(page()).toBe('en');
    expect(store.choice()).toBeNull();
    await TestBed.inject(Router).navigateByUrl('/home');
    await vi.waitFor(() => expect(language()).toBe('ru'));
  });

  it('a choice changes the page without a reload', async () => {
    const store = setup({ browser: ['en'] });
    await store.ready();
    store.choose('lv');
    TestBed.tick();
    await vi.waitFor(() => expect(language()).toBe('lv'));
    expect(page()).toBe('lv');
  });

  it('of two quick choices the last one stays', async () => {
    const store = setup({ browser: ['en'] });
    store.choose('ru');
    const first = store.ready();
    store.choose('lv');
    await Promise.all([store.ready(), first]);
    expect(language()).toBe('lv');
  });

  it('without a connection the page stays in the language it has', async () => {
    const store = setup({ browser: ['en'] });
    await store.ready();
    vi.spyOn(SHELL_TEXTS, 'load').mockRejectedValue(new Error('offline'));
    store.choose('ru');
    await store.ready();
    expect(language()).toBe('en');
    expect(page()).toBe('en');
  });

  it('a guest: the choice stays in the browser for the next opening', async () => {
    setup().choose('lv');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('lv');
    expect(patch).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    expect(setup().wanted()).toBe('lv');
  });

  it('"as in the browser" forgets the choice', () => {
    const store = setup();
    store.choose('lv');
    store.choose(null);
    expect(store.wanted()).toBe('ru');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
  });

  it('signed in: the choice goes to the account, and the one of the account wins', () => {
    localStorage.setItem(LANGUAGE_KEY, 'en');
    const store = setup({ preferences: { language: 'lv' } });
    TestBed.tick();
    expect(store.wanted()).toBe('lv');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('lv');
    store.choose('ru');
    expect(patch).toHaveBeenCalledWith('me/preferences', { language: 'ru' });
    expect(store.wanted()).toBe('ru');
    store.choose(null);
    expect(patch).toHaveBeenLastCalledWith('me/preferences', {
      language: null,
    });
    expect(store.choice()).toBeNull();
  });

  it('an unknown word in the browser is no choice', () => {
    localStorage.setItem(LANGUAGE_KEY, 'de');
    expect(setup().choice()).toBeNull();
  });
});
