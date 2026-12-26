import { showLanguage } from '@shared/i18n/language';
import { afterEach, describe, expect, it } from 'vitest';
import { gamesCalendarLinks } from './games-calendar-links';

describe('gamesCalendarLinks', () => {
  afterEach(() => showLanguage('en'));

  it('the language of the page goes into the subscription, English as before (S10.206)', () => {
    expect(gamesCalendarLinks().feed).toMatch(/\/calendar\.ics$/);
    showLanguage('lv');
    const { webcal, google, next } = gamesCalendarLinks();
    expect(webcal).toMatch(/^webcal:.+\/calendar\.ics\?lang=lv$/);
    expect(google).toContain(encodeURIComponent(webcal));
    expect(next).toMatch(/\/next\.ics\?lang=lv$/);
  });
});
