import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TeamNameComponent } from './team-name';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

function render(name: string) {
  const fixture = TestBed.createComponent(TeamNameComponent);
  fixture.componentRef.setInput('name', name);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
const text = (el: Element | null) => el?.textContent?.trim();

describe('sfl-team-name (S10.182)', () => {
  it('the captain stands apart from the word Team, a name of two words whole', () => {
    const el = render('Team Oleg Baguzin');
    expect(text(el.querySelector('[data-captain]'))).toBe('Oleg Baguzin');
    expect(text(el)?.replace(/\s+/g, ' ')).toBe('Team Oleg Baguzin');
  });

  it('a team without a captain is called by its colour', () => {
    const el = render('Yellow');
    expect(text(el)).toBe('Yellow');
    expect(el.querySelector('[data-captain]')).toBeNull();
  });

  it('the word of the page is as quiet as the English one (S10.204)', async () => {
    await loadTexts('ru');
    showLanguage('ru');
    const el = render('Команда Oleg');
    expect(text(el.querySelector('[data-captain]'))).toBe('Oleg');
    showLanguage('en');
  });
});
