import { TestBed } from '@angular/core/testing';
import { FeatureState } from '@shared/config/feature-state';
import { language, showLanguage } from '@shared/i18n/language';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageStore } from './language.store';

function setup({ on = true, browser = ['ru-RU'] } = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(browser);
  TestBed.inject(FeatureState).follow(
    of(
      on
        ? { on: ['FF_SHELL_LANGUAGE'], off: [] }
        : { on: [], off: ['FF_SHELL_LANGUAGE'] },
    ),
    'guest',
  );
  return TestBed.inject(LanguageStore);
}
const page = () => document.documentElement.lang;

describe('LanguageStore (S10.202)', () => {
  afterEach(() => {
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
});
