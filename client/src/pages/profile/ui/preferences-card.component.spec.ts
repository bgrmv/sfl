import { loadTexts } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Preferences } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpService } from '@shared/api/http.service';
import { AuthService } from '@shared/auth/auth.service';
import { LanguageStore } from '@shared/store/language.store';
import { RATING_SYSTEM_KEY } from '@shared/store/rating-system.store';
import { PreferencesCardComponent } from './preferences-card.component';

function setup(preferences: Preferences = {}) {
  let stored = preferences;
  const patch = vi.fn((_url: string, input: object) => {
    stored = Object.fromEntries(
      Object.entries({ ...stored, ...input }).filter(([, v]) => v !== null),
    );
    return of<unknown>(stored);
  });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: { user: signal({ id: 'u1', roles: ['USER'], preferences }) },
      },
      { provide: HttpService, useValue: { patch } },
    ],
  });
  const fixture = TestBed.createComponent(PreferencesCardComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === text,
    )!;
  return {
    el,
    patch,
    button,
    click: (text: string) => {
      button(text).click();
      fixture.detectChanges();
    },
    pressed: (label: string) =>
      el
        .querySelector(`[aria-label="${label}"] [aria-checked="true"]`)
        ?.textContent?.trim(),
  };
}

describe('Preferences in the profile (S10.169)', () => {
  beforeEach(() => localStorage.clear());

  it('shows the way of the site when nothing is chosen; there is nothing to reset', () => {
    const { pressed, button } = setup();
    expect(pressed('Season')).toBe('Current season');
    expect(pressed('View of lists')).toBe('As the page has it');
    expect(pressed('Numbers in Statistics')).toBe('Total');
    expect(pressed('Scoring system')).toBe('Ancient');
    expect(button('Reset to defaults').disabled).toBe(true);
  });

  it('saves a choice at once and says so; the way of the site is no choice', () => {
    const { click, pressed, patch, el } = setup();
    click('All time');
    expect(patch).toHaveBeenLastCalledWith('me/preferences', {
      season: 'career',
    });
    expect(pressed('Season')).toBe('All time');
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Saved');
    click('Current season');
    expect(patch).toHaveBeenLastCalledWith('me/preferences', { season: null });
  });

  it('a failure is told and the switch goes back', () => {
    const { click, pressed, patch, el } = setup({ view: 'table' });
    patch.mockReturnValue(throwError(() => new Error('no')));
    click('Cards');
    expect(pressed('View of lists')).toBe('Table');
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('reset gives everything back, the system of the browser too', () => {
    localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
    const { click, pressed } = setup({ season: 'career', values: 'game' });
    expect(pressed('Scoring system')).toBe('Positional');
    click('Reset to defaults');
    expect(pressed('Season')).toBe('Current season');
    expect(pressed('Numbers in Statistics')).toBe('Total');
    expect(pressed('Scoring system')).toBe('Ancient');
  });

  describe('in the language of the page (S10.205)', () => {
    afterEach(() => showLanguage('en'));

    it('a choice is sent by its key, whatever the words', async () => {
      const { patch, click, pressed } = setup({ view: 'table' });
      TestBed.inject(LanguageStore).keepInBrowser('lv');
      TestBed.tick();
      await loadTexts('lv');
      TestBed.tick();
      expect(pressed('Sarakstu skats')).toBe('Tabula');
      click('Visas sezonas');
      expect(patch).toHaveBeenCalledWith(expect.any(String), {
        season: 'career',
      });
      expect(pressed('Sezona')).toBe('Visas sezonas');
    });
  });
});
