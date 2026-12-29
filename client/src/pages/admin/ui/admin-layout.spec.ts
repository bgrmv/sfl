import { seasonOf } from '@sfl/domain';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  GamesStore,
  MissingGamesStore,
  ProcessQueueStore,
  WORKING_SEASON_KEY,
} from '@entities/game';
import { NotificationCountsStore } from '@entities/notification';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureService } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminClaimsQueue } from '../model/claims-queue';
import { AdminCommentsQueue } from '../model/comments-queue';
import { SeasonClosingState } from '../model/season-closing';
import { ADMIN_SIDEBAR_KEY, AdminLayoutComponent } from './admin-layout';
import { environment as prodEnvironment } from '../../../environments/environment.prod';

const missingLoad = vi.fn();
const queueLoad = vi.fn();
let lastFixture: { detectChanges(): void; whenStable(): Promise<unknown> };

function setup(
  flagsOn: boolean | ((key: string) => boolean) = true,
  games: unknown[] = [],
  roles: string[] = ['ADMIN'],
  missing = 0,
) {
  missingLoad.mockClear();
  queueLoad.mockClear();
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminLayoutComponent, {
    set: { providers: [] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: NotificationCountsStore,
        useValue: { total: () => 3, watch: vi.fn() },
      },
      ...(flagsOn === true
        ? []
        : [
            {
              provide: FeatureService,
              useValue: {
                isOn: typeof flagsOn === 'function' ? flagsOn : () => false,
              },
            },
          ]),
      {
        provide: MissingGamesStore,
        useValue: {
          total: signal(missing + 5),
          // The working season has `missing` Saturdays; an older one has 5 more
          seasons: signal([
            {
              season: seasonOf(new Date()),
              numbers: Array.from({ length: missing }, (_, i) => i + 1),
            },
            { season: 2020, numbers: [1, 2, 3, 4, 5] },
          ]),
          load: missingLoad,
        },
      },
      {
        provide: ProcessQueueStore,
        useValue: { summary: signal({ waiting: 412 }), load: queueLoad },
      },
      {
        provide: GamesStore,
        useValue: {
          initGamesStore: vi.fn(),
          gamesEntities: signal(games),
        },
      },
      {
        provide: AdminCommentsQueue,
        useValue: { load: vi.fn(), queue: signal([]) },
      },
      // The real ones ask the server: `whenStable` then waits for the network
      {
        provide: AdminClaimsQueue,
        useValue: { load: vi.fn(), queue: signal([]) },
      },
      {
        provide: SeasonClosingState,
        useValue: { ensure: vi.fn(), pending: signal(null) },
      },
      {
        provide: AuthService,
        useValue: authStub(roles, { email: 'admin@example.com' }),
      },
    ],
  });
  const fixture = TestBed.createComponent(AdminLayoutComponent);
  lastFixture = fixture;
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AdminLayoutComponent', () => {
  it('has the bell: the header of the site is not shown here (S10.159)', () => {
    const bell = (on: boolean) =>
      setup(key => key !== 'FF_PUBLIC_NOTIFICATIONS' || on).querySelector(
        'sfl-notification-bell a',
      );
    expect(bell(true)?.getAttribute('aria-label')).toBe(
      'Notifications, 3 unread',
    );
    expect(bell(false)).toBeNull();
  });

  it('gives the floating panels of the page the left edge of main, to stand in its corner (owner 2026-12-20)', async () => {
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return { left: this.tagName === 'MAIN' ? 264 : 0 } as DOMRect;
      });
    const el = setup();
    await lastFixture.whenStable();
    lastFixture.detectChanges();
    expect(
      el.querySelector('main')!.style.getPropertyValue('--sfl-main-left'),
    ).toBe('264px');
    rect.mockRestore();
  });

  it('on a phone the menu is folded behind a button and folds again after a choice (S10.209)', async () => {
    const el = setup();
    const aside = el.querySelector('aside')!;
    const button = el.querySelector<HTMLButtonElement>('[data-phone-menu]')!;
    const state = () => [
      button.getAttribute('aria-expanded'),
      aside.classList.contains('phone-open'),
    ];
    expect(button.textContent?.trim()).toBe('Menu');
    expect(button.getAttribute('aria-controls')).toBe('admin-nav');
    expect(state()).toEqual(['false', false]);

    button.click();
    lastFixture.detectChanges();
    expect(state()).toEqual(['true', true]);

    await TestBed.inject(Router).navigateByUrl('/?page=1');
    lastFixture.detectChanges();
    expect(state()).toEqual(['false', false]);

    button.click();
    lastFixture.detectChanges();
    aside.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    lastFixture.detectChanges();
    expect(state()).toEqual(['false', false]);
  });

  it('the working season kept in this browser stays chosen in the menu after a reload (S10.103)', () => {
    const today = seasonOf(new Date());
    localStorage.setItem(
      WORKING_SEASON_KEY,
      JSON.stringify({ season: today - 2, chosenIn: today }),
    );
    const select = setup().querySelector<HTMLSelectElement>('#admin-season')!;

    expect(select.value).toBe(String(today - 2));
    expect(select.selectedOptions[0].value).toBe(String(today - 2));
  });

  it('the sidebar is called SFL Dashboard (S10.120)', () => {
    expect(
      setup().querySelector('.brand')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe('SFL Dashboard');
  });

  it('the SFL logo in the sidebar is a link to the public home page', () => {
    const logo = setup().querySelector<HTMLAnchorElement>('.brand a');

    expect(logo).not.toBeNull();
    expect(logo?.getAttribute('href')).toBe('/home');
    expect(logo?.getAttribute('aria-label')).toBe('SFL, home');
    expect(logo?.textContent).toContain('SFL');
  });

  it('keeps the text link to the public site in the footer', () => {
    const link = setup().querySelector<HTMLAnchorElement>('.foot a');

    expect(link?.getAttribute('href')).toBe('/home');
  });

  it('the link to the match wizard goes with its flag (S10.217)', () => {
    const links = (on: boolean) =>
      [...setup(on).querySelectorAll('a')].map(a => a.getAttribute('href'));

    expect(links(false)).not.toContain('/admin/wizard');
    expect(links(true)).toContain('/admin/wizard');
  });

  it('the Games counter is the number of drafts on review', () => {
    const draft = (id: string, over: Record<string, unknown> = {}) => ({
      id,
      status: 'draft',
      teams: [{ id: 't1' }, { id: 't2' }],
      statistics: [
        {
          playerId: 'a',
          teamId: 't1',
          isCaptain: true,
          position: 'GK',
          isMVP: true,
        },
        { playerId: 'b', teamId: 't2', isCaptain: true, position: 'DEF' },
      ],
      confirmations: [],
      ...over,
    });
    const el = setup(true, [
      draft('g1', { createdBy: 'ann' }),
      draft('g2', { createdBy: 'me' }),
      draft('g3', {
        createdBy: 'ann',
        confirmations: [{ accountId: 'me', at: 'x' }],
      }),
      draft('g4', { status: 'new' }),
    ]);
    const review = [...el.querySelectorAll('a')].find(
      a => a.getAttribute('href') === '/admin/games',
    )!;
    // Every draft counts, whoever made it: g1, g2 (mine) and g3; g4 is still being filled in
    expect(review.querySelector('.count')?.textContent?.trim()).toBe('3');
    expect(review.querySelector('.count')?.getAttribute('aria-label')).toBe(
      '3 on review',
    );
  });

  it('Games: a new game, the page of the games (S10.120), the old games (S10.40), closing a season (S10.140)', () => {
    const el = setup();
    const group = el.querySelector('[role="group"][aria-labelledby]')!;
    const label = el.querySelector(`#${group.getAttribute('aria-labelledby')}`);
    expect(label?.textContent?.trim()).toBe('Games');
    expect(
      [...group.querySelectorAll('a')].map(a => [
        a.querySelector('.label')?.textContent?.trim(),
        a.getAttribute('href'),
      ]),
    ).toEqual([
      ['New game', '/admin/wizard'],
      ['Games', '/admin/games'],
      ['Schedule', '/admin/schedule'],
      ['Process games', '/admin/process'],
      ['Close season', '/admin/season-close'],
    ]);
  });

  it('the old games that wait are counted in the menu and in the icon at the top (S10.40)', () => {
    const el = setup();
    expect(queueLoad).toHaveBeenCalled();
    expect(
      el
        .querySelector('nav a[href="/admin/process"] .count')
        ?.textContent?.trim(),
    ).toBe('412');
    const icon = el.querySelector('main .waiting');
    expect(icon?.getAttribute('href')).toBe('/admin/process');
    expect(icon?.getAttribute('aria-label')).toBe('Process games, 412 waiting');
  });

  it.each([
    [
      'the flag is off',
      (key: string) => key !== 'FF_ADMIN_PAGE_PROCESS',
      'ADMIN',
    ],
    ['a moderator does not fill the games', true, 'MODERATOR'],
  ] as const)('no old games: %s', (_, flags, role) => {
    const el = setup(flags, [], [role]);
    expect(el.querySelector('a[href="/admin/process"]')).toBeNull();
    expect(queueLoad).not.toHaveBeenCalled();
  });

  it('every link is under a heading: Games, Players, People, Content, Settings (Overview alone)', () => {
    const el = setup();
    const groups = [...el.querySelectorAll('[role="group"]')].map(g =>
      el
        .querySelector(`#${g.getAttribute('aria-labelledby')}`)
        ?.textContent?.trim(),
    );
    expect(groups).toEqual([
      'Games',
      'Players',
      'People',
      'Content',
      'Settings',
    ]);
    // Footballers are not accounts: a group of their own (S10.106)
    const players = el.querySelectorAll('[role="group"]')[1];
    expect(
      [...players.querySelectorAll('a .label')].map(l => l.textContent?.trim()),
    ).toEqual(['Players', 'Add player', 'Player claims']);
    // Roles and permissions is a section of its own, not one of the people (S10.105)
    const settings = el.querySelectorAll('[role="group"]')[4];
    expect(
      [...settings.querySelectorAll('a .label')].map(l =>
        l.textContent?.trim(),
      ),
    ).toEqual([
      'Roles and permissions',
      'Feature flags',
      'Server',
      'Visits',
      'Backups',
    ]);
    const people = el.querySelectorAll('[role="group"]')[2];
    expect(
      [...people.querySelectorAll('a .label')].map(l => l.textContent?.trim()),
    ).toContain('Users and access');
    const outside = [...el.querySelectorAll('nav > a')].map(a =>
      a.getAttribute('href'),
    );
    expect(outside.every(href => href === '/admin')).toBe(true);
  });

  it('a heading and a top link have a bold icon, the pages of a group a thin one', () => {
    const el = setup();
    const weight = (svg: Element | null | undefined) =>
      Number(svg?.getAttribute('stroke-width'));
    const regular = 1.8;

    for (const label of el.querySelectorAll('.group-label'))
      expect(
        weight(label.querySelector('svg')),
        label.textContent!,
      ).toBeGreaterThan(regular);
    expect(weight(el.querySelector('nav > a svg'))).toBeGreaterThan(regular);
    const inGroup = [...el.querySelectorAll('.group a svg')];
    expect(inGroup.length).toBeGreaterThan(0);
    for (const svg of inGroup) expect(weight(svg)).toBeLessThan(regular);
  });

  it('a moderator on prod has Games, Users, Comments, Tags and Media, nothing for higher roles', () => {
    const prod = (key: string) =>
      (prodEnvironment.features as Record<string, boolean>)[key] === true;
    const el = setup(prod, [], ['MODERATOR']);

    expect(
      [...el.querySelectorAll('nav a')].map(a => a.getAttribute('href')),
    ).toEqual([
      '/admin/games',
      '/admin/users',
      '/admin/comments',
      '/admin/tags',
      '/admin/media',
    ]);
  });

  it('a moderator with every flag on also has the Overview, Users, Comments, Tags and Media', () => {
    const el = setup(true, [], ['MODERATOR']);

    expect(
      [...el.querySelectorAll('nav a')].map(a => a.getAttribute('href')),
    ).toEqual([
      '/admin',
      '/admin/games',
      '/admin/users',
      '/admin/comments',
      '/admin/tags',
      '/admin/media',
    ]);
  });

  it('an editor has everything but the pages of the admin (ADR 0030)', () => {
    const hrefs = [
      ...setup(true, [], ['EDITOR']).querySelectorAll('nav a'),
    ].map(a => a.getAttribute('href'));

    expect(hrefs).toContain('/admin/wizard');
    expect(hrefs).toContain('/admin/games');
    expect(hrefs).toContain('/admin/users');
    expect(hrefs).not.toContain('/admin/releases');
  });

  it('a moderator has the page of the games, not the wizard', () => {
    const group = setup(true, [], ['MODERATOR']).querySelector(
      '[role="group"]',
    )!;
    expect(
      [...group.querySelectorAll('a')].map(a => a.getAttribute('href')),
    ).toEqual(['/admin/games']);
  });

  it('every page of the menu has an icon', () => {
    const links = [...setup().querySelectorAll('nav a')];
    expect(links.length).toBeGreaterThan(5);
    for (const a of links)
      expect(
        a.querySelector('sfl-icon svg')?.innerHTML,
        a.textContent!,
      ).not.toBe('');
  });

  it('Games counts the drafts on review, 0 too, muted: empty, not unknown', () => {
    const count = (el: HTMLElement) =>
      [...el.querySelectorAll('a')]
        .find(a => a.getAttribute('href') === '/admin/games')!
        .querySelector('.count');
    const empty = setup();
    expect(count(empty)?.textContent?.trim()).toBe('0');
    expect(count(empty)?.classList).toContain('zero');
    expect(count(empty)?.getAttribute('aria-label')).toBe('nothing on review');
  });

  it('the missing Saturdays are asked for the page Games (S10.103)', () => {
    setup(true, [], ['ADMIN'], 12);
    expect(missingLoad).toHaveBeenCalled();
  });

  it('a moderator is not asked the missing Saturdays: he does not fill the games', () => {
    setup(true, [], ['MODERATOR'], 12);
    expect(missingLoad).not.toHaveBeenCalled();
  });
  describe('the sidebar narrows to a rail of icons (S10.134)', () => {
    const toggle = (el: HTMLElement) =>
      el.querySelector<HTMLButtonElement>('button.collapse');
    const click = (el: HTMLElement) => {
      toggle(el)!.click();
      lastFixture.detectChanges();
    };

    it('the button narrows the menu: the icons stay, each link keeps its name for the reader and the tooltip', () => {
      const el = setup();
      expect(toggle(el)?.getAttribute('aria-label')).toBe('Collapse menu');
      expect(toggle(el)?.getAttribute('aria-expanded')).toBe('true');
      expect(toggle(el)?.getAttribute('aria-controls')).toBe('admin-nav');
      expect(el.querySelector('aside')?.classList).not.toContain('collapsed');

      click(el);

      expect(el.querySelector('aside')?.classList).toContain('collapsed');
      expect(toggle(el)?.getAttribute('aria-label')).toBe('Expand menu');
      expect(toggle(el)?.getAttribute('aria-expanded')).toBe('false');
      const games = [...el.querySelectorAll('nav a')].find(
        a => a.getAttribute('href') === '/admin/games',
      )!;
      expect(games.querySelector('.label')?.textContent?.trim()).toBe('Games');
      expect(games.getAttribute('title')).toBe('Games');
      expect(games.querySelector('sfl-icon')).not.toBeNull();
      // The counter stays as a badge on the icon
      expect(games.querySelector('.count')).not.toBeNull();
      // The working season and the footer wait for the wide menu
      expect(el.querySelector('#admin-season')).toBeNull();
      expect(el.querySelector('.foot')).toBeNull();

      click(el);
      expect(el.querySelector('aside')?.classList).not.toContain('collapsed');
      expect(el.querySelector('#admin-season')).not.toBeNull();
    });

    it('the narrow menu is kept in this browser after a reload', () => {
      const first = setup();
      click(first);
      expect(localStorage.getItem(ADMIN_SIDEBAR_KEY)).toBe('collapsed');

      const again = setup();
      expect(again.querySelector('aside')?.classList).toContain('collapsed');

      click(again);
      expect(localStorage.getItem(ADMIN_SIDEBAR_KEY)).toBeNull();
    });

    it('without FF_ADMIN_SIDEBAR_COLLAPSE there is no button and the menu stays wide', () => {
      localStorage.setItem(ADMIN_SIDEBAR_KEY, 'collapsed');
      const el = setup(key => key !== 'FF_ADMIN_SIDEBAR_COLLAPSE');
      expect(toggle(el)).toBeNull();
      expect(el.querySelector('aside')?.classList).not.toContain('collapsed');
    });

    it('a wide link has no tooltip: its name is on the screen', () => {
      const games = [...setup().querySelectorAll('nav a')].find(
        a => a.getAttribute('href') === '/admin/games',
      )!;
      expect(games.hasAttribute('title')).toBe(false);
    });
  });
});
