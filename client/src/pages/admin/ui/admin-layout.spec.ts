import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GamesStore } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService } from '@shared/ui/kit';
import { describe, expect, it, vi } from 'vitest';
import { AdminCommentsQueue } from '../model/comments-queue';
import { AdminLayoutComponent } from './admin-layout';

function setup(flagsOn = true, games: unknown[] = [], admin = true) {
  TestBed.resetTestingModule();
  TestBed.overrideComponent(AdminLayoutComponent, {
    set: { providers: [] },
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      ...(flagsOn
        ? []
        : [{ provide: FeatureService, useValue: { isOn: () => false } }]),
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
        useValue: {
          user: signal({ id: 'me', email: 'admin@example.com' }),
          isAdmin: signal(admin),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(AdminLayoutComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AdminLayoutComponent', () => {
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
    expect(links).not.toContain('/admin/confirm');
  });

  it('the Games counter shows the drafts that wait for me, not the new games nor mine', () => {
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
      draft('g1'),
      draft('g2', { confirmations: [{ accountId: 'me', at: 'x' }] }),
      draft('g3', { status: 'new' }),
    ]);
    const games = [...el.querySelectorAll('a')].find(
      a => a.getAttribute('href') === '/admin/confirm',
    )!;

    expect(games.querySelector('.count')?.textContent?.trim()).toBe('1');
  });

  it('Games is a group: a new game, all games, the games to confirm and the ones I confirmed', () => {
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
      ['To confirm', '/admin/confirm'],
      ['Confirmed by me', '/admin/confirm/mine'],
      ['All games', '/admin/games'],
    ]);
  });

  it('a moderator has the lists of games, not the wizard', () => {
    const group = setup(true, [], false).querySelector('[role="group"]')!;
    expect(
      [...group.querySelectorAll('a')].map(a => a.getAttribute('href')),
    ).toEqual(['/admin/confirm', '/admin/confirm/mine', '/admin/games']);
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

  it('the three lists of games count their games, 0 too, muted: empty, not unknown', () => {
    const count = (el: HTMLElement, href: string) =>
      [...el.querySelectorAll('a')]
        .find(a => a.getAttribute('href') === href)!
        .querySelector('.count');
    const empty = setup();
    for (const href of [
      '/admin/confirm',
      '/admin/confirm/mine',
      '/admin/games',
    ]) {
      expect(count(empty, href)?.textContent?.trim(), href).toBe('0');
      expect(count(empty, href)?.classList, href).toContain('zero');
    }
    expect(count(empty, '/admin/confirm')?.getAttribute('aria-label')).toBe(
      'nothing waiting',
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
    expect(count(el, '/admin/confirm')?.textContent?.trim()).toBe('1');
    expect(count(el, '/admin/confirm/mine')?.textContent?.trim()).toBe('1');
    expect(count(el, '/admin/games')?.textContent?.trim()).toBe('3');
    expect(count(el, '/admin/games')?.getAttribute('aria-label')).toBe(
      '3 games',
    );
  });
});
