import { TestBed } from '@angular/core/testing';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureState } from '@shared/config/feature-state';
import { showLanguage } from '@shared/i18n/language';
import { LANGUAGE_KEY } from '@shared/store/language.store';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageMenuComponent } from './language-menu';
import { LanguageSwitchComponent } from './language-switch';

function configure() {
  TestBed.configureTestingModule({
    providers: [{ provide: AuthService, useValue: authStub(null) }],
  });
  TestBed.inject(FeatureState).follow(
    of({ on: ['FF_PUBLIC_SHELL_LANGUAGE'], off: [] }),
    'guest',
  );
}
const radios = (el: HTMLElement) => [
  ...el.querySelectorAll<HTMLElement>('[role="radio"]'),
];
const text = (el: Element) => el.textContent!.trim();

describe('The language in the header (S10.203)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    showLanguage('en');
    document.documentElement.lang = 'en';
  });

  function setup() {
    configure();
    const fixture = TestBed.createComponent(LanguageMenuComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    const trigger = el.querySelector<HTMLButtonElement>(
      'button[aria-expanded]',
    )!;
    const act = (fn: () => void) => {
      fn();
      TestBed.tick();
      fixture.detectChanges();
    };
    return { el, trigger, act };
  }

  it('shows the letters of the language and says its name', () => {
    const { trigger } = setup();
    expect(text(trigger)).toBe('EN');
    expect(trigger.getAttribute('aria-label')).toBe('Language: English, EN');
  });

  it('each language calls itself, in its own language; the one that is on is marked', () => {
    const { el, trigger, act } = setup();
    expect(radios(el)).toEqual([]);
    act(() => trigger.click());
    expect(radios(el).map(r => [text(r), r.lang])).toEqual([
      ['English', 'en'],
      ['Latviešu', 'lv'],
      ['Русский', 'ru'],
    ]);
    expect(radios(el).map(r => r.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
    ]);
  });

  it('a choice changes the page at once and is kept; Escape gives the focus back', async () => {
    const { el, trigger, act } = setup();
    act(() => trigger.click());
    act(() => radios(el)[1].click());
    await vi.waitFor(() => {
      act(() => undefined);
      expect(text(trigger)).toBe('LV');
    });
    expect(trigger.getAttribute('aria-label')).toBe('Valoda: Latviešu, LV');
    expect(document.documentElement.lang).toBe('lv');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('lv');

    act(() =>
      radios(el)[1].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      ),
    );
    expect(radios(el)).toEqual([]);
    expect(document.activeElement).toBe(trigger);
  });

  it('the settings have "as in the browser" too: it is on until somebody chooses', () => {
    configure();
    const fixture = TestBed.createComponent(LanguageSwitchComponent);
    fixture.componentRef.setInput('withBrowser', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const on = () =>
      text(radios(el).find(r => r.getAttribute('aria-checked') === 'true')!);
    expect(on()).toBe('As in the browser');
    radios(el)[3].click();
    fixture.detectChanges();
    expect(on()).toBe('Русский');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('ru');
    radios(el)[0].click();
    fixture.detectChanges();
    expect(on()).toBe('As in the browser');
    expect(localStorage.getItem(LANGUAGE_KEY)).toBeNull();
  });
});
