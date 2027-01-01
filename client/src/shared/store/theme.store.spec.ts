import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Preferences } from '@sfl/schemas';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpService } from '@shared/api/http.service';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureState } from '@shared/config/feature-state';
import { THEME_KEY, ThemeStore } from './theme.store';

/** The device: `light` says what it prefers, `turn` changes it while the page is open. */
function device(light: boolean) {
  let listener: (() => void) | undefined;
  const query = {
    matches: light,
    addEventListener: (_: string, fn: () => void) => (listener = fn),
  };
  vi.stubGlobal('matchMedia', () => query);
  return (next: boolean) => {
    query.matches = next;
    listener?.();
  };
}

function setup(preferences: Preferences | null = null) {
  const patch = vi.fn((_url: string, input: object) => of(input));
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
  const store = TestBed.inject(ThemeStore);
  TestBed.tick();
  return { store, patch };
}

const shown = () => document.documentElement.dataset['theme'];

describe('The theme of the site (S10.50)', () => {
  beforeEach(() => device(false));
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset['theme'];
  });

  it('is dark until somebody chooses, on a light device too', () => {
    device(true);
    const { store } = setup();
    expect(store.choice()).toBe('dark');
    expect(shown()).toBe('dark');
  });

  it('a guest: the choice is shown at once and kept in the browser', () => {
    const { store, patch } = setup();
    store.choose('light');
    TestBed.tick();
    expect(shown()).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(patch).not.toHaveBeenCalled();
  });

  it('the bar of the phone follows the theme (S10.240)', () => {
    // eslint-disable-next-line no-restricted-syntax -- a constant of this test
    document.head.insertAdjacentHTML(
      'beforeend',
      `<meta name="theme-color" content="#0d0c0a" /><style id="t">[data-theme='light'] { --sfl-bg: #f2ebdc; }</style>`,
    );
    const bar = document.querySelector('meta[name="theme-color"]')!;
    setup().store.choose('light');
    TestBed.tick();
    expect(bar.getAttribute('content')).toBe('#f2ebdc');
    bar.remove();
    document.getElementById('t')!.remove();
  });

  it('auto is the theme of the device and follows it without a reload', () => {
    const turn = device(true);
    localStorage.setItem(THEME_KEY, 'auto');
    setup();
    expect(shown()).toBe('light');
    turn(false);
    TestBed.tick();
    expect(shown()).toBe('dark');
  });

  it('the choice of the account wins and is left in the browser for the next opening', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const { store } = setup({ theme: 'light' });
    expect(store.choice()).toBe('light');
    expect(shown()).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('signed in: a choice goes to the account', () => {
    const { store, patch } = setup({});
    store.choose('auto');
    expect(patch).toHaveBeenCalledWith('me/preferences', { theme: 'auto' });
  });

  it('an unknown word in the browser is no choice', () => {
    localStorage.setItem(THEME_KEY, 'blue');
    expect(setup().store.choice()).toBe('dark');
  });

  it('dark for everybody while the switch is off, the choice is not lost', () => {
    localStorage.setItem(THEME_KEY, 'light');
    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_THEME_SWITCH'] }),
      'guest',
    );
    TestBed.inject(ThemeStore);
    TestBed.tick();
    expect(shown()).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
});
