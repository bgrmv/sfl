import { seasonOf } from '@sfl/domain';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  GamesStore,
  MissingGamesStore,
  WORKING_SEASON_KEY,
} from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FeatureService } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminCommentsQueue } from '../model/comments-queue';
import { AdminLayoutComponent } from './admin-layout';
import { environment as prodEnvironment } from '../../../environments/environment.prod';

const missingLoad = vi.fn();
let lastFixture: { detectChanges(): void; whenStable(): Promise<unknown> };

function setup(
  flagsOn: boolean | ((key: string) => boolean) = true,
  games: unknown[] = [],
  roles: string[] = ['ADMIN'],
  missing = 0,
) {
  missingLoad.mockClear();
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminLayoutComponent, {
    set: { providers: [] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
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

  it('the link to the match wizard has no flag: it is there with every flag off', () => {
    const links = [...setup(false).querySelectorAll('a')].map(a =>
      a.getAttribute('href'),
    );

    expect(links).toContain('/admin/wizard');
    expect(links).not.toContain('/admin/review');
  });

  it('the Games on review counter is the number of drafts that wait for me', () => {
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
      a => a.getAttribute('href') === '/admin/review',
    )!;
    // Every draft counts, whoever made it: g1, g2 (mine) and g3; g4 is still being filled in
    expect(review.querySelector('.count')?.textContent?.trim()).toBe('3');
    expect(review.querySelector('.count')?.getAttribute('aria-label')).toBe(
      '3 on review',
    );
  });

  it('Games is a group: a new game, the lists of games, the schedule', () => {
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
      ['Games on review', '/admin/review'],
      ['Season games', '/admin/games'],
      ['Missing games', '/admin/missing'],
      ['Process games', '/admin/process'],
      ['Schedule', '/admin/schedule'],
    ]);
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
    ).toEqual(['Roles and permissions']);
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

  it('a moderator on prod has Games on review, Season games and Users, nothing for higher roles', () => {
    const prod = (key: string) =>
      (prodEnvironment.features as Record<string, boolean>)[key] === true;
    const el = setup(prod, [], ['MODERATOR']);

    expect(
      [...el.querySelectorAll('nav a')].map(a => a.getAttribute('href')),
    ).toEqual(['/admin/review', '/admin/games', '/admin/users']);
  });

  it('a moderator with every flag on also has the Overview, Users, Comments and Media', () => {
    const el = setup(true, [], ['MODERATOR']);

    expect(
      [...el.querySelectorAll('nav a')].map(a => a.getAttribute('href')),
    ).toEqual([
      '/admin',
      '/admin/review',
      '/admin/games',
      '/admin/users',
      '/admin/comments',
      '/admin/media',
    ]);
  });

  it('an editor has everything but the pages of the admin (ADR 0030)', () => {
    const hrefs = [
      ...setup(true, [], ['EDITOR']).querySelectorAll('nav a'),
    ].map(a => a.getAttribute('href'));

    expect(hrefs).toContain('/admin/wizard');
    expect(hrefs).toContain('/admin/missing');
    expect(hrefs).toContain('/admin/users');
    expect(hrefs).not.toContain('/admin/releases');
  });

  it('a moderator has the lists of games, not the wizard', () => {
    const group = setup(true, [], ['MODERATOR']).querySelector(
      '[role="group"]',
    )!;
    expect(
      [...group.querySelectorAll('a')].map(a => a.getAttribute('href')),
    ).toEqual(['/admin/review', '/admin/games']);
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

  it('the lists of games count their games, 0 too, muted: empty, not unknown', () => {
    const count = (el: HTMLElement, href: string) =>
      [...el.querySelectorAll('a')]
        .find(a => a.getAttribute('href') === href)!
        .querySelector('.count');
    const empty = setup();
    for (const href of ['/admin/review', '/admin/games']) {
      expect(count(empty, href)?.textContent?.trim(), href).toBe('0');
      expect(count(empty, href)?.classList, href).toContain('zero');
    }
    expect(count(empty, '/admin/review')?.getAttribute('aria-label')).toBe(
      'nothing on review',
    );

    const stats = [
      {
        playerId: 'a',
        teamId: 't1',
        isCaptain: true,
        position: 'GK',
        isMVP: true,
      },
      { playerId: 'b', teamId: 't2', isCaptain: true, position: 'DEF' },
    ];
    const teams = [{ id: 't1' }, { id: 't2' }];
    const el = setup(true, [
      {
        id: 'g1',
        status: 'draft',
        teams,
        statistics: stats,
        confirmations: [],
      },
      {
        id: 'g2',
        status: 'published',
        teams,
        statistics: stats,
        confirmations: [{ accountId: 'me', at: 'x' }],
      },
      { id: 'g3', status: 'skipped', teams: [], statistics: [] },
      { id: 'g4', status: 'furture', teams: [], statistics: [] },
    ]);
    expect(count(el, '/admin/review')?.textContent?.trim()).toBe('1');

    expect(count(el, '/admin/games')?.textContent?.trim()).toBe('3');
    expect(count(el, '/admin/games')?.getAttribute('aria-label')).toBe(
      '3 games',
    );
  });

  it('Missing games counts the past Saturdays without a game of the working season (S10.103) and is counted again when the games change', () => {
    const el = setup(true, [], ['ADMIN'], 12);
    const link = [...el.querySelectorAll('a')].find(
      a => a.getAttribute('href') === '/admin/missing',
    )!;
    expect(link.querySelector('.count')?.textContent?.trim()).toBe('12');
    expect(link.querySelector('.count')?.getAttribute('aria-label')).toBe(
      '12 missing',
    );
    expect(missingLoad).toHaveBeenCalled();
  });

  it('a moderator has no Missing games: he does not fill the games', () => {
    const el = setup(true, [], ['MODERATOR'], 12);
    expect(el.querySelector('a[href="/admin/missing"]')).toBeNull();
    expect(missingLoad).not.toHaveBeenCalled();
  });
});
