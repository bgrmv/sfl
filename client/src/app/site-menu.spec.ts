import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureState } from '@shared/config/feature-state';
import { ReleaseSeenService } from '@shared/lib/latest-release';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { SiteMenuComponent } from './site-menu';

let host: HTMLElement | undefined;
afterEach(() => host?.remove());

async function setup(url = '/home', off: string[] = []) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(null) },
    ],
  });
  const fixture = TestBed.createComponent(SiteMenuComponent);
  fixture.componentRef.setInput('url', url);
  TestBed.inject(FeatureState).follow(of({ on: [], off }), 'guest');
  await fixture.whenStable();
  const el = (host = fixture.nativeElement as HTMLElement);
  document.body.append(el);
  const more = el.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
  const act = (fn: () => void) => {
    fn();
    fixture.detectChanges();
  };
  return {
    fixture,
    el,
    more,
    act,
    open: () => act(() => more.click()),
    isOpen: () => el.querySelector('#site-menu-more') !== null,
    main: () =>
      [...el.querySelectorAll('.bar a')].map(a => a.getAttribute('href')),
    group: (title: string) =>
      [...el.querySelectorAll('section')]
        .find(s => s.querySelector('h2')?.textContent?.trim() === title)
        ?.querySelectorAll('a'),
    current: () =>
      [...el.querySelectorAll('a[aria-current]')].map(a => [
        a.getAttribute('href'),
        a.getAttribute('aria-current'),
      ]),
  };
}

describe('The menu of the site (S10.191)', () => {
  it('has the main pages in sight and the rest in groups under More', async () => {
    const { main, more, open, isOpen, el, group } = await setup();
    expect(main()).toEqual([
      '/home',
      '/games',
      '/players',
      '/stats',
      '/captains',
    ]);
    expect(isOpen()).toBe(false);
    open();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(more.getAttribute('aria-controls')).toBe('site-menu-more');
    expect(
      [...el.querySelectorAll('h2')].map(h => h.textContent?.trim()),
    ).toEqual(['League', 'Look closer', 'Rules', 'The site']);
    expect([...group('Rules')!].map(a => a.getAttribute('href'))).toEqual([
      '/scoring',
      '/rules',
      '/rules/symbols',
      '/vote',
    ]);
  });

  it('a page that is off is nowhere, a group without pages has no title', async () => {
    const { main, open, group, el } = await setup('/home', [
      'FF_PUBLIC_PAGE_PLAYERS',
      'FF_PUBLIC_PAGE_COMPARE',
      'FF_PUBLIC_PAGE_MEDIA',
      'FF_PUBLIC_PAGE_TAGS',
    ]);
    open();
    expect(main()).not.toContain('/players');
    expect(el.querySelector('a[href="/players"]')).toBeNull();
    expect(group('Look closer')).toBeUndefined();
    expect(group('Rules')).toBeDefined();
  });

  it('Players has no place in the bar of a phone, so More has it there', async () => {
    const { open, group } = await setup('/players/12');
    open();
    const players = group('League')![0];
    expect(players.getAttribute('href')).toBe('/players');
    expect(players.closest('li')!.classList).toContain('phone-only');
  });

  it('marks the page the person is on, a page inside a section too', async () => {
    const { fixture, act, more, open, current } =
      await setup('/games?season=1');
    expect(current()).toEqual([['/games', 'page']]);
    expect(more.classList).not.toContain('active');

    act(() => fixture.componentRef.setInput('url', '/games/details/2026/3'));
    expect(current()).toEqual([['/games', 'true']]);

    act(() => fixture.componentRef.setInput('url', '/rules/symbols'));
    expect(more.classList).toContain('active');
    open();
    // Not the Codex, whose address is the beginning of this one
    expect(current()).toEqual([['/rules/symbols', 'page']]);
  });

  it('Escape closes More and gives the focus back to its button', async () => {
    const { act, more, open, isOpen, group } = await setup();
    open();
    const link = group('Rules')![0];
    link.focus();
    act(() =>
      link.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      ),
    );
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(more);
  });

  it('closes when the focus leaves it, by a click outside and with a new page', async () => {
    const { fixture, act, more, open, isOpen, group } = await setup();
    const leave = (to: Element) =>
      act(() =>
        more.dispatchEvent(
          new FocusEvent('focusout', { relatedTarget: to, bubbles: true }),
        ),
      );
    open();
    leave(group('Rules')![0]);
    expect(isOpen()).toBe(true);
    leave(document.body);
    expect(isOpen()).toBe(false);

    open();
    act(() => document.body.click());
    expect(isOpen()).toBe(false);

    // «Back» of a phone changes the page under the open menu
    open();
    act(() => fixture.componentRef.setInput('url', '/stats'));
    expect(isOpen()).toBe(false);
  });

  it('says that there is a new release until it is read', async () => {
    const { act, more, open, el } = await setup();
    const seen = TestBed.inject(ReleaseSeenService);
    act(() => seen.unseen.set(true));
    open();
    const item = el.querySelector('a[href="/releases"]')!;
    expect(more.textContent).toContain('new release');
    expect(item.textContent).toContain('new release');
    act(() => seen.unseen.set(false));
    expect(more.textContent).not.toContain('new release');
  });

  it('a phone finds the theme under More', async () => {
    const { open, el } = await setup();
    open();
    expect(el.querySelector('sfl-theme-switch.phone-only')).not.toBeNull();
  });
});
