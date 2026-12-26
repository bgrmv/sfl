import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BROWSER_STORAGE } from '@shared/config/browser-storage';
import { LEAGUE_CONTACTS } from '@shared/config/league-contacts';
import { PrivacyPageComponent } from './privacy.page';

describe('PrivacyPageComponent', () => {
  it('says what is kept and how to leave, and keeps the statistics', () => {
    const fixture = TestBed.createComponent(PrivacyPageComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('What we keep');
    expect(text).toContain('Leaving or correcting');
    expect(text).toContain('Former player');
    expect(text).toContain('The games you played');
    expect(text).toContain('Google sees');
  });

  it('names everything the site keeps in the browser: what, why and for how long', () => {
    const fixture = TestBed.createComponent(PrivacyPageComponent);
    fixture.detectChanges();
    const rows = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-stored]',
      ),
    ].map(row => row.textContent?.replace(/\s+/g, ' ') ?? '');

    expect(rows).toHaveLength(BROWSER_STORAGE.length);
    for (const item of BROWSER_STORAGE) {
      const row = rows.find(r => r.includes(item.key));
      expect(row).toContain(item.what);
      expect(row).toContain(item.until);
    }
  });

  it('says where to write: a stub is a text, a real address is a link (S10.188)', () => {
    const contact = () => {
      const fixture = TestBed.createComponent(PrivacyPageComponent);
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).querySelector(
        '[data-contact]',
      )!;
    };
    expect(contact().textContent).toContain('dummy email');
    expect(contact().querySelector('a')).toBeNull();

    TestBed.resetTestingModule();
    TestBed.overrideProvider(LEAGUE_CONTACTS, {
      useValue: {
        email: { text: 'league@test.lv', href: 'mailto:league@test.lv' },
        lines: [],
        socials: [],
      },
    });
    expect(contact().querySelector('a')?.getAttribute('href')).toBe(
      'mailto:league@test.lv',
    );
  });

  it('names the other sites the browser may ask', () => {
    const fixture = TestBed.createComponent(PrivacyPageComponent);
    fixture.detectChanges();
    const text =
      (fixture.nativeElement as HTMLElement).textContent?.replace(
        /\s+/g,
        ' ',
      ) ?? '';

    expect(text).toContain('may come from Google');
    expect(text).not.toContain('Gravatar');
    expect(text).toContain('YouTube');
    expect(text).not.toContain('the only other request');
  });
});
