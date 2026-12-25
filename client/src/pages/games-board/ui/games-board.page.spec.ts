import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { PreferencesStore } from '@shared/store/preferences.store';
import { seasonLabel, seasonOf } from '@sfl/domain';
import { NEVER, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { GamesBoardPageComponent } from './games-board.page';

const season = seasonOf(new Date());
const game = (number: number, status: string) => ({
  id: `g${number}`,
  number,
  season,
  status,
  playedAt: new Date(Date.UTC(season - 1, 11, 6 + number * 7)),
  teams: [
    { id: 'T1', name: 'BMW' },
    { id: 'T2', name: 'HONDA' },
  ],
  statistics: [],
  metadata: { scoreFirstDraft: 3, scoreSecondDraft: 1, mvpListIds: [] },
});

const people = [
  { id: 'p1', nickname: 'Otter' },
  { id: 'p2', nickname: 'Wolf' },
  { id: 'p3', nickname: 'Lynx' },
];

function render(
  games: unknown[],
  loading = false,
  findPublished = vi.fn((_: number, offset: number) =>
    loading ? NEVER : of(games.slice(offset, offset + 10)),
  ),
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The staff: everything the server gives it must still stay out of the public list
      { provide: AuthService, useValue: { can: () => true, user: () => null } },
    ],
  });
  TestBed.overrideComponent(GamesBoardPageComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: { findPublished } },
        {
          provide: GamesStore,
          useValue: {
            loading: signal(loading),
            initGamesStore: vi.fn(),
            gamesEntities: signal(games),
          },
        },
        { provide: PlayersService, useValue: {} },
        {
          provide: PlayersStore,
          useValue: { loading: signal(false), playersEntities: signal(people) },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(GamesBoardPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  return Object.assign(el, { fixture, findPublished });
}

describe('GamesBoardPageComponent: the public games list (S10.102)', () => {
  it('shows published games only, without status, Edit or Create game, even to the staff', () => {
    const el = render([
      game(1, 'published'),
      game(2, 'draft'),
      game(3, 'skipped'),
    ]);

    const rows = [...el.querySelectorAll('tbody tr')].map(r =>
      r.textContent?.trim(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Game 1');
    const head = el.querySelector('thead')?.textContent ?? '';
    expect(head).not.toContain('Status');
    expect(el.querySelector('table')?.textContent).not.toMatch(
      /Draft|Published|Skipped|Edit/,
    );
    expect(el.textContent).not.toContain('Create game');
  });

  it('the staff may tick Drafts: the drafts join the list, each marked Draft (S10.30)', () => {
    const el = render([game(2, 'draft'), game(1, 'published')]);
    const box = el.querySelector<HTMLInputElement>(
      '[data-testid="drafts"] input',
    )!;
    box.click();
    el.fixture.detectChanges();
    expect(el.findPublished).toHaveBeenLastCalledWith(season, 0, 10, true);
    const rows = [...el.querySelectorAll('tbody tr')].map(r =>
      r.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Game 2');
    expect(rows[0]).toContain('Draft');
    expect(rows[1]).not.toContain('Draft');
  });

  it('names the seasons as every other page, S26/27 and not 2027 (S10.166)', () => {
    const el = render([game(1, 'published')]);
    const group = el.querySelector('sfl-segmented')!;
    const names = [0, 1, 2].map(i => seasonLabel(season - i));
    const buttons = [...group.querySelectorAll('button')];
    expect(buttons.map(b => b.textContent?.trim())).toEqual(names);

    // The choice still asks the server by the year
    buttons[1].click();
    el.fixture.detectChanges();
    TestBed.tick();
    expect(el.findPublished).toHaveBeenLastCalledWith(season - 1, 0);
    expect(el.textContent).toContain(names[1]);
  });

  it('each MVP stands next to their own medal, gold first (S10.165)', () => {
    const el = render([
      {
        ...game(1, 'published'),
        statistics: [
          { playerId: 'p1', mvpPlace: 3 },
          { playerId: 'p2', mvpPlace: 2 },
          { playerId: 'p3', mvpPlace: 1 },
        ],
        metadata: {
          scoreFirstDraft: 3,
          scoreSecondDraft: 1,
          mvpListIds: ['p1', 'p2', 'p3'],
        },
      },
    ]);
    const mvps = [...el.querySelectorAll('tbody .mvp')].map(m => [
      m.querySelector('sfl-mvp-medal')?.getAttribute('aria-label'),
      m.textContent?.replace(/\s+/g, ' ').trim(),
    ]);
    // The medal of the place and its number, not a yellow word (S10.178)
    expect(mvps.map(([medal]) => medal)).toEqual([
      'Gold MVP',
      'Silver MVP',
      'Bronze MVP',
    ]);
    expect(mvps.map(([, text]) => text)).toEqual([
      '1 Lynx',
      '2 Wolf',
      '3 Otter',
    ]);
  });

  it('the MVPs of an old game have no medals: names with commas', () => {
    const el = render([
      {
        ...game(1, 'published'),
        statistics: [{ playerId: 'p1' }, { playerId: 'p2' }],
        metadata: {
          scoreFirstDraft: 3,
          scoreSecondDraft: 1,
          mvpListIds: ['p1', 'p2'],
        },
      },
    ]);
    const cell = el.querySelector('tbody tr td:last-child');
    expect(cell?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Otter, Wolf');
  });

  it('the filters do not offer the goals of a draft', () => {
    const el = render([game(1, 'published')]);

    const options = [...el.querySelectorAll('option')].map(o =>
      o.textContent?.trim(),
    );
    expect(options.join(' ')).not.toMatch(/draft|Status/i);
  });

  it('a season without published games says so with a card', () => {
    const el = render([game(2, 'draft')]);

    expect(el.querySelector('table')).toBeNull();
    const state = el.querySelector('sfl-state');
    expect(state?.textContent).toContain('No games yet');
  });

  it('while the games load, a skeleton stands in for the table', () => {
    const el = render([], true);

    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();
    expect(el.querySelector('[role=status]')).not.toBeNull();
  });

  it('brings the games in portions of 10, newest first; the end of the list asks the next one', () => {
    const games = Array.from({ length: 12 }, (_, i) =>
      game(12 - i, 'published'),
    );
    const el = render(games);
    const numbers = () =>
      [...el.querySelectorAll('tbody tr td:first-child')].map(td =>
        td.textContent?.trim(),
      );
    expect(el.findPublished).toHaveBeenCalledWith(season, 0);
    expect(numbers()).toHaveLength(10);
    expect(numbers()[0]).toBe('Game 12');

    (el.querySelector('[data-more]') as HTMLButtonElement).click();
    el.fixture.detectChanges();
    expect(el.findPublished).toHaveBeenLastCalledWith(season, 10);
    expect(numbers()).toHaveLength(12);
    expect(el.querySelector('[data-more]')).toBeNull();
    expect(el.textContent).toContain('All games of the season are here.');
  });

  it('the end of the list coming into view asks the next portion, without NG0203', () => {
    const seen: Element[] = [];
    let fire: (entries: { isIntersecting: boolean }[]) => void = () => {};
    class Observer {
      constructor(cb: typeof fire) {
        fire = cb;
      }
      observe(el: Element) {
        seen.push(el);
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', Observer);
    try {
      const games = Array.from({ length: 12 }, (_, i) =>
        game(12 - i, 'published'),
      );
      const el = render(games);
      TestBed.tick();
      expect(seen.length).toBeGreaterThan(0);
      fire([{ isIntersecting: true }]);
      el.fixture.detectChanges();
      expect(el.findPublished).toHaveBeenLastCalledWith(season, 10);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('filters by an MVP of the loaded games, a choice and not a word (S10.102)', () => {
    const el = render([game(1, 'published')]);
    const fields = [
      ...el.querySelectorAll('[aria-label="Filter column"] option'),
    ].map(o => o.textContent?.trim());
    expect(fields).toContain('MVP');
    // Medals exist from S26/27 (S10.101)
    expect(fields.includes('Medal')).toBe(season >= 2027);
    const pick = el.querySelector(
      '[aria-label="Filter column"]',
    ) as HTMLSelectElement;
    pick.value = 'mvp';
    pick.dispatchEvent(new Event('change'));
    el.fixture.detectChanges();
    expect(
      el.querySelector('select[aria-label="Filter value"]'),
    ).not.toBeNull();
  });

  it('an empty season says when games come and offers the season before (S10.167)', () => {
    const el = render([]);
    const state = () => el.querySelector('sfl-state')!;
    expect(state().textContent).toContain('The next Saturday is');
    const opened = vi.spyOn(TestBed.inject(PreferencesStore), 'opened');
    state().querySelector('button')!.click();
    // It is the choice of a season, as in the list above (S10.169)
    expect(opened).toHaveBeenCalledWith(String(season - 1));
    el.fixture.detectChanges();
    TestBed.tick();
    expect(el.findPublished).toHaveBeenLastCalledWith(season - 1, 0);
    el.fixture.detectChanges();
    expect(state().textContent).toContain('No games in this season');
    expect(state().textContent).not.toContain('The next Saturday is');
  });

  it('a failed answer does not say that the season has no games (S10.167)', () => {
    const el = render(
      [],
      false,
      vi.fn(() => throwError(() => new Error('down'))),
    );
    expect(el.textContent).toContain('The games did not load');
    expect(el.textContent).not.toContain('No games yet');
  });
});
