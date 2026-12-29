import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FEATURES } from '@shared/config/feature-flags';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { beforeEach, describe, expect, it } from 'vitest';
import { CompareSystemsPageComponent } from './compare-systems.page';

const text = (el: Element | null) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

function render() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(CompareSystemsPageComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('CompareSystemsPageComponent (S10.70)', () => {
  beforeEach(() => localStorage.clear());

  it('shows no made up data: neither this page nor the page of the points', () => {
    expect(FEATURES.FF_PUBLIC_COMPARE_SYSTEMS.dummy).toBe(false);
    expect(FEATURES.FF_PUBLIC_SCORING_PAGE.dummy).toBe(false);
    expect(render().el.querySelector('[data-dummy]')).toBeNull();
  });

  it('shows the counted points of both systems', () => {
    const { el } = render();
    expect(
      [...el.querySelectorAll('[data-row="own-goal"] td')].map(text),
    ).toEqual(['Own goal', '0', '−1', 'differs']);
    expect(text(el.querySelector('[data-row="draw"]'))).toContain('+0.5');
  });

  it('leaves only the differences on request', () => {
    const { fixture, el } = render();
    el.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-row="goal-foot"]')).toBeNull();
    expect(el.querySelector('[data-row="result-GK"]')).not.toBeNull();
  });

  it('counts the example for the chosen position and result (S10.223)', () => {
    const { fixture, el } = render();
    const example = el.querySelector('[data-testid="try-it"]')!;
    const press = (name: string) => {
      [...example.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
        .find(b => text(b) === name)!
        .click();
      fixture.detectChanges();
    };
    const counted = (system: string) =>
      [...example.querySelectorAll(`[data-system="${system}"] dd`)].map(text);

    expect([...example.querySelectorAll('[role="radio"]')].map(text)).toEqual([
      ...['Goalkeeper', 'Defender', 'Midfielder', 'Forward'],
      ...['Win', 'Draw', 'Loss'],
    ]);
    expect(counted('Ancient')).toEqual(['+1', '0', '1']);
    expect(counted('Positional')).toEqual(['+1', '+3', '4']);

    press('Loss');
    press('Goalkeeper');
    expect(counted('Ancient')).toEqual(['+1', '0', '1']);
    expect(counted('Positional')).toEqual(['+1', '−4', '−3']);
    expect(text(example)).toContain('The team lost.');

    press('Draw');
    expect(counted('Positional')).toEqual(['+1', '+0.5', '1.5']);
  });

  it('chooses either system with the switch of the tables, also back to the ancient one', () => {
    const { fixture, el } = render();
    const store = TestBed.inject(RatingSystemStore);
    const press = (name: string) => {
      [...el.querySelectorAll<HTMLButtonElement>('sfl-system-switch button')]
        .find(b => text(b) === name)!
        .click();
      fixture.detectChanges();
    };
    press('Positional');
    expect(store.system()).toBe('Positional');
    press('Ancient');
    expect(store.system()).toBe('Ancient');
  });

  it('speaks the language of the page (S10.212)', async () => {
    showLanguage('lv');
    await loadTexts('lv');
    const { el } = render();
    expect(text(el.querySelector('[data-row="draw"]'))).toContain('+0,5');
    expect(text(el.querySelector('[data-row="result-GK"] td'))).toBe(
      'Uzvara / zaudējums, vārtsargs',
    );
    showLanguage('en');
  });
});
