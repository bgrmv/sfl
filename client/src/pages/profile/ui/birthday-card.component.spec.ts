import { loadTexts } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { TestBed } from '@angular/core/testing';
import type { Birthday, BirthdayInput } from '@sfl/schemas';
import { FeatureState } from '@shared/config/feature-state';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfileService } from '../api/profile.service';
import { BirthdayCardComponent } from './birthday-card.component';

function setup(
  stored: Birthday = { birthDate: null, visibility: 'hidden' },
  setBirthday = vi.fn((input: BirthdayInput) => of<Birthday>(input)),
  choice = true,
) {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ProfileService,
        useValue: { birthday: () => of(stored), setBirthday },
      },
    ],
  });
  const flag = ['FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE'] as const;
  TestBed.inject(FeatureState).follow(
    of({ on: choice ? [...flag] : [], off: choice ? [] : [...flag] }),
    'me',
  );
  const fixture = TestBed.createComponent(BirthdayCardComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const parts = [
    '#birthday-date-year',
    '#birthday-date-month',
    '#birthday-date',
  ].map(id => el.querySelector<HTMLInputElement | HTMLSelectElement>(id)!);
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === text,
    )!;
  return {
    el,
    date: () => parts.map(p => p.value).join('-'),
    button,
    setBirthday,
    type: (value: string) => {
      const typed = value.split('-');
      parts.forEach((part, i) => {
        part.value = typed[i] ?? '';
        part.dispatchEvent(
          new Event(part instanceof HTMLSelectElement ? 'change' : 'input'),
        );
      });
      fixture.detectChanges();
    },
    leave: () => {
      parts[2].dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      fixture.detectChanges();
    },
    click: (text: string) => {
      button(text).click();
      fixture.detectChanges();
    },
    submit: () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    },
    chosen: () =>
      el.querySelector('[aria-checked="true"]')?.textContent?.trim(),
  };
}

describe('Birthday in the profile (S10.180)', () => {
  it('a date an admin wrote down is shown to the person, hidden from the others', () => {
    const { date, chosen, el } = setup({
      birthDate: '1991-03-02',
      visibility: 'hidden',
    });
    expect(date()).toBe('1991-03-2');
    expect(chosen()).toBe('Hide');
    expect(el.textContent).toContain('Nobody is told');
  });

  it('says who sees what before saving, and saves only on Save', () => {
    const { el, type, click, submit, button, setBirthday } = setup();
    expect(button('Save').disabled).toBe(true);
    type('1991-03-02');
    click('Day and month');
    expect(el.textContent).toContain('Your age and the year stay hidden');
    click('With age');
    expect(el.textContent).toContain('how old you turn');
    expect(setBirthday).not.toHaveBeenCalled();

    submit();
    expect(setBirthday).toHaveBeenCalledWith({
      birthDate: '1991-03-02',
      visibility: 'age',
    });
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Saved');
    expect(button('Save').disabled).toBe(true);
  });

  it('nothing to show without a date', () => {
    const { el, click, button } = setup();
    click('Day and month');
    expect(button('Save').disabled).toBe(true);
    expect(el.textContent).toContain('Enter the date of birth');
  });

  it('a date in the future is refused', () => {
    const { el, type, leave, button } = setup();
    type('2999-01-01');
    leave();
    expect(button('Save').disabled).toBe(true);
    expect(el.textContent).toContain('The whole date, between 1900 and today');
  });

  it('half a date is a mistake only once the field is left', () => {
    const { el, type, leave, button } = setup();
    type('-03-2');
    expect(button('Save').disabled).toBe(true);
    expect(el.textContent).not.toContain('The whole date');
    leave();
    expect(el.textContent).toContain('The whole date');
  });

  it('an emptied date is removed', () => {
    const { type, submit, setBirthday } = setup({
      birthDate: '1991-03-02',
      visibility: 'hidden',
    });
    type('');
    submit();
    expect(setBirthday).toHaveBeenCalledWith({
      birthDate: null,
      visibility: 'hidden',
    });
  });

  it('a failure is told and the choice stays to try again', () => {
    const { el, click, submit, chosen, button } = setup(
      { birthDate: '1991-03-02', visibility: 'hidden' },
      vi.fn(() => throwError(() => new Error('no'))),
    );
    click('With age');
    submit();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(chosen()).toBe('With age');
    expect(button('Save').disabled).toBe(false);
  });

  describe('without the choice (S10.234)', () => {
    const withoutChoice = (stored: Birthday) => setup(stored, undefined, false);

    it('a date is saved to be shown, and the card says who sees it', () => {
      const { el, type, submit, setBirthday } = withoutChoice({
        birthDate: null,
        visibility: 'day',
      });
      expect(el.querySelector('sfl-segmented')).toBeNull();
      type('1991-03-02');
      expect(el.textContent).toContain('Your age and the year stay hidden');
      submit();
      expect(setBirthday).toHaveBeenCalledWith({
        birthDate: '1991-03-02',
        visibility: 'day',
      });
    });

    it('a shown date can be removed', () => {
      const { type, submit, setBirthday } = withoutChoice({
        birthDate: '1991-03-02',
        visibility: 'day',
      });
      type('');
      submit();
      expect(setBirthday).toHaveBeenCalledWith({
        birthDate: null,
        visibility: 'day',
      });
    });

    it('who chose to hide it before stays hidden and is told so', () => {
      const { el, type, submit, setBirthday } = withoutChoice({
        birthDate: '1991-03-02',
        visibility: 'hidden',
      });
      expect(el.textContent).toContain('Nobody is told');
      type('1991-03-04');
      submit();
      expect(setBirthday).toHaveBeenCalledWith({
        birthDate: '1991-03-04',
        visibility: 'hidden',
      });
    });
  });

  describe('in the language of the page (S10.205)', () => {
    afterEach(() => showLanguage('en'));

    it('the choice and the months are the same under other words', async () => {
      const { el, chosen, button, click, setBirthday, submit } = setup({
        birthDate: '1991-03-02',
        visibility: 'day',
      });
      showLanguage('ru');
      await loadTexts('ru');
      TestBed.tick();
      expect(chosen()).toBe('День и месяц');
      expect(
        el
          .querySelector<HTMLSelectElement>('#birthday-date-month')!
          .selectedOptions[0].textContent!.trim(),
      ).toBe('Март');
      click('С возрастом');
      expect(button('Сохранить').disabled).toBe(false);
      submit();
      expect(setBirthday).toHaveBeenCalledWith({
        birthDate: '1991-03-02',
        visibility: 'age',
      });
    });
  });
});
