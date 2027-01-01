import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import {
  LEAGUE_CONTACTS,
  type LeagueContacts,
} from '@shared/config/league-contacts';
import { FeatureState } from '@shared/config/feature-state';
import { FooterComponent } from './footer';

function render(contacts?: LeagueContacts) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      ...(contacts ? [{ provide: LEAGUE_CONTACTS, useValue: contacts }] : []),
    ],
  });
  const fixture = TestBed.createComponent(FooterComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}
const NONE: LeagueContacts = { lines: [], socials: [] };
const headings = (el: HTMLElement) =>
  [...el.querySelectorAll('h2')].map(h => h.textContent!.trim());

describe('FooterComponent (S10.174)', () => {
  it('sends the reader to the original articles, in a new tab', () => {
    const { el } = render();
    const link = el.querySelector<HTMLAnchorElement>('.origin a')!;
    expect(link.href).toBe('https://sport.kornatovsky.lv/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.textContent).toContain('sport.kornatovsky.lv');
    expect(link.textContent).toContain('opens in a new tab');
    expect(el.querySelector('.origin')!.textContent).toContain('2010');
  });

  it('the menu has only the pages that are on', async () => {
    const { fixture, el } = render();
    const hrefs = () =>
      [...el.querySelectorAll('nav a')].map(a => a.getAttribute('href'));
    expect(hrefs()).toContain('/games');
    expect(hrefs()).toContain('/scoring');

    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_PAGE_SCORING'] }),
      'guest',
    );
    await fixture.whenStable();
    expect(hrefs()).toContain('/games');
    expect(hrefs()).not.toContain('/scoring');
  });

  it('without contacts and socials there are no empty columns or made up texts', () => {
    const { el } = render(NONE);
    expect(headings(el)).not.toContain('Contacts');
    expect(headings(el)).not.toContain('Follow us');
    expect(el.textContent).not.toMatch(/example|\[|owner/i);
  });

  it('shows the contacts and the socials the owner gave', () => {
    const { el } = render({
      email: { text: 'league@test.lv', href: 'mailto:league@test.lv' },
      lines: [{ text: 'Some beach' }],
      socials: [{ name: 'Telegram', href: 'https://t.me/test' }],
    });
    expect(headings(el)).toContain('Contacts');
    expect(headings(el)).toContain('Follow us');
    expect(el.textContent).toContain('Some beach');
    expect(el.querySelector('a[href="mailto:league@test.lv"]')).not.toBeNull();
    const social = el.querySelector<HTMLAnchorElement>(
      'a[href="https://t.me/test"]',
    )!;
    expect(social.textContent).toContain('Telegram');
    expect(social.rel).toContain('noopener');
  });

  it('keeps the place of the contacts with stubs that lead nowhere (S10.188)', () => {
    const { el } = render();
    const items = [...el.querySelectorAll('li')];
    for (const stub of ['dummy email', 'dummy social']) {
      const item = items.find(li => li.textContent!.trim() === stub);
      expect(item, stub).toBeDefined();
      expect(item!.querySelector('a'), stub).toBeNull();
    }
    expect(el.querySelector('a[href^="https://t.me/"]')).not.toBeNull();
  });

  it('offers to install the site, which leaves with its flag (S10.240)', async () => {
    const { fixture, el } = render();
    expect(el.querySelector('sfl-install-app')).not.toBeNull();

    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_INSTALL'] }),
      'guest',
    );
    await fixture.whenStable();
    expect(el.querySelector('sfl-install-app')).toBeNull();
  });

  it('has the switch of the theme, which leaves with its flag (S10.50)', async () => {
    const { fixture, el } = render();
    expect(el.querySelector('.bottom sfl-theme-switch')).not.toBeNull();

    TestBed.inject(FeatureState).follow(
      of({ on: [], off: ['FF_PUBLIC_SHELL_THEME_SWITCH'] }),
      'guest',
    );
    await fixture.whenStable();
    expect(el.querySelector('sfl-theme-switch')).toBeNull();
  });
});
