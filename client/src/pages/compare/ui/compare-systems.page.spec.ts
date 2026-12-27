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

  it('counts the example, the loss too', () => {
    const example = text(render().el.querySelector('[data-testid="try-it"]'));
    expect(example).toContain('4 in the positional one after a win');
    expect(example).toContain('After a loss it would be −2');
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
