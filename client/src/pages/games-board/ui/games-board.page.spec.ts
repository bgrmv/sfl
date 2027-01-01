import { loadTexts } from '@shared/i18n/texts';
import { showLanguage } from '@shared/i18n/language';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { PreferencesStore } from '@shared/store/preferences.store';
import { saturdaysOfSeason, seasonLabel, seasonOf } from '@sfl/domain';
import { NEVER, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FeatureService } from '@shared/ui/kit';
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
  // The nickname never stands for the team (the owner, 2026-12-28)
  { id: 'p1', displayName: 'Otter', user: { nickname: 'Boss' } },
  { id: 'p2', displayName: 'Wolf' },
  { id: 'p3', displayName: 'Lynx' },
];

function render(
  games: unknown[],
  loading = false,
  findPublished = vi.fn((_: number, offset: number) =>
    loading ? NEVER : of(games.slice(offset, offset + 10)),
  ),
  view = 'table',
  skipped: unknown = of([]),
  covers: (ids: readonly string[]) => unknown = () => of([]),
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap({ view }) } },
      },
      // The staff: everything the server gives it must still stay out of the public list
      { provide: AuthService, useValue: { can: () => true, user: () => null } },
    ],
  });
  TestBed.overrideComponent(GamesBoardPageComponent, {
    set: {
      providers: [
        {
          provide: GameService,
          useValue: { findPublished, skipped: () => skipped },
        },
        {
          provide: GamesStore,
          useValue: {
            loading: signal(loading),
            initGamesStore: vi.fn(),
            gamesEntities: signal(games),
          },
        },
        { provide: MediaService, useValue: { covers } },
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

  it('a poster shows the preview of its game; the table asks for none (S15.21)', () => {
    const covers = vi.fn((ids: readonly string[]) =>
      of([
        {
          gameId: ids[0],
          photos: 4,
          videos: 0,
          cover: { id: 'm1', kind: 'photo', variants: [] },
        },
      ]),
    );
    const games = [game(2, 'published'), game(1, 'published')];
    const draw = (view: string) =>
      render(games, false, undefined, view, undefined, covers);
    const el = draw('posters');
    el.fixture.detectChanges();
    expect(covers).toHaveBeenCalledWith(['g2', 'g1'], false);
    const posters = [...el.querySelectorAll('[data-poster]')];
    expect(posters.map(p => !!p.querySelector('sfl-game-cover'))).toEqual([
      true,
      false,
    ]);
    covers.mockClear();
    draw('table');
    expect(covers).not.toHaveBeenCalled();
  });

  it('names the weeks without a game with the public reason (S10.32)', () => {
    const el = render(
      [game(1, 'published')],
      false,
      undefined,
      'table',
      of([
        { season: 2027, number: 3, reason: 'Pitch is closed' },
        { season: 2027, number: 4, reason: '' },
      ]),
    );
    const lines = [
      ...el.querySelectorAll('[aria-label="Weeks without a game"] li'),
    ].map(li => li.textContent?.trim());
    expect(lines).toEqual([
      '19 December 2026: no game. Pitch is closed',
      '26 December 2026: no game',
    ]);
  });

  it('the games are shown when the skipped weeks did not come', () => {
    const el = render(
      [game(1, 'published')],
      false,
      undefined,
      'table',
      throwError(() => new Error('down')),
    );
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(el.querySelector('[aria-label="Weeks without a game"]')).toBeNull();
  });

  it('the staff may tick Drafts: the drafts join the list, each marked Draft (S10.30)', () => {
    const el = render([game(2, 'draft'), game(1, 'published')]);
    const box = el.querySelector<HTMLInputElement>(
      '[data-testid="drafts"] input',
    )!;
    box.click();
    el.fixture.detectChanges();
    expect(el.findPublished).toHaveBeenLastCalledWith(
      season,
      0,
      10,
      true,
      'all',
    );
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
    const select = el.querySelector<HTMLSelectElement>(
      'select[aria-label="Season"]',
    )!;
    const names = [0, 1, 2].map(i => seasonLabel(season - i));
    expect([...select.options].map(o => o.text.trim())).toEqual(names);

    // The choice still asks the server by the year
    select.value = String(season - 1);
    select.dispatchEvent(new Event('change'));
    el.fixture.detectChanges();
    TestBed.tick();
    expect(el.findPublished).toHaveBeenLastCalledWith(
      season - 1,
      0,
      10,
      false,
      'all',
    );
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
      m.querySelector('sfl-person-name')?.textContent?.trim(),
    ]);
    // The medal of the place and its number, not a yellow word (S10.178)
    expect(mvps.map(([medal]) => medal)).toEqual([
      'Gold MVP',
      'Silver MVP',
      'Bronze MVP',
    ]);
    expect(mvps.map(([, text]) => text)).toEqual(['Lynx', 'Wolf', 'Otter']);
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
    expect(el.findPublished).toHaveBeenCalledWith(season, 0, 10, false, 'all');
    expect(numbers()).toHaveLength(10);
    expect(numbers()[0]).toBe('Game 12');

    (el.querySelector('[data-more]') as HTMLButtonElement).click();
    el.fixture.detectChanges();
    expect(el.findPublished).toHaveBeenLastCalledWith(
      season,
      10,
      10,
      false,
      'all',
    );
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
      expect(el.findPublished).toHaveBeenLastCalledWith(
        season,
        10,
        10,
        false,
        'all',
      );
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

  it('ready lists: one press narrows the table by the result (S10.189)', () => {
    const el = render([game(1, 'published'), game(2, 'published')]);
    const labels = [
      ...el.querySelectorAll('sfl-ready-filters [role="group"] select'),
    ].map(x => x.getAttribute('aria-label'));
    expect(labels.slice(0, 3)).toEqual(['Captain', 'Result', 'MVP']);
    const result = el.querySelector<HTMLSelectElement>(
      'sfl-ready-filters select[aria-label="Result"]',
    )!;
    const count = (value: string) => {
      result.value = value;
      result.dispatchEvent(new Event('change'));
      el.fixture.detectChanges();
      return el.querySelectorAll('tbody tr td:first-child').length;
    };
    const parts = ['draw', 'one', 'more'].map(count);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(2);
    expect(count('')).toBe(2);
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
    expect(el.findPublished).toHaveBeenLastCalledWith(
      season - 1,
      0,
      10,
      false,
      'all',
    );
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

describe('GamesBoardPageComponent: the views (S10.181)', () => {
  const goal = (n: number, teamId: string, authorId: string) => ({
    n,
    kind: 'goal',
    teamId,
    authorId,
    assistIds: [],
  });
  /** Otter's team was 0:1 behind and won 2:1; the second game is a win of the other team. */
  const games = [
    {
      ...game(2, 'published'),
      metadata: { scoreFirstDraft: 0, scoreSecondDraft: 4, mvpListIds: [] },
    },
    {
      ...game(1, 'published'),
      teams: [
        { id: 'T1', name: 'HONDA', color: 'RED' },
        { id: 'T2', name: 'BMW', color: 'YELLOW' },
      ],
      statistics: [
        { playerId: 'p1', teamId: 'T1', isCaptain: true, mvpPlace: 1 },
        { playerId: 'p2', teamId: 'T2', isCaptain: true },
      ],
      metadata: {
        scoreFirstDraft: 2,
        scoreSecondDraft: 1,
        captainFirstDraft: 'p1',
        captainSecondDraft: 'p2',
        mvpListIds: ['p1'],
      },
      events: [goal(1, 'T2', 'p2'), goal(2, 'T1', 'p1'), goal(3, 'T1', 'p1')],
      halfTimeAfter: 1,
    },
    game(3, 'draft'),
  ];
  const open = (view: string) => render(games, false, undefined, view);
  const text = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('opens on the posters: a link per published game, the draft stays out', () => {
    const el = open('');
    const posters = [...el.querySelectorAll('[data-poster]')];
    expect(posters.map(p => p.getAttribute('href'))).toEqual([
      `/games/details/${season}/2`,
      `/games/details/${season}/1`,
    ]);
    expect(el.querySelector('table')).toBeNull();
    expect(text(posters[1])).toContain('Otter');
    expect(posters[1].querySelector('sfl-mvp-medal')).not.toBeNull();
    // The field has the colour of the team that won: HONDA is red though it stands first
    const field = posters[1].querySelector<HTMLElement>('.hatch')!;
    expect(field.style.background).toContain('var(--sfl-team-red)');
    expect(field.style.background).not.toContain('yellow');
    expect(text(posters[1].querySelector('.score'))).toMatch(/^\d+:\d+$/);
    // Every card is of one build, the newest too (S15.30)
    for (const p of posters) {
      expect(
        [...p.querySelector('.board')!.children].map(
          c => c.className || c.localName,
        ),
      ).toEqual(['stage', 'teams', 'sfl-game-mvps', 'foot']);
      expect(p.querySelectorAll('.team .name')).toHaveLength(2);
    }
  });

  it('the switch changes the view and keeps it in the address', () => {
    const el = open('');
    const views = [
      ...el.querySelectorAll<HTMLButtonElement>('sfl-segmented button'),
    ];
    expect(views.map(text)).toEqual(['Posters', 'Season', 'Goals', 'Table']);
    views[3].click();
    el.fixture.detectChanges();
    expect(el.querySelector('table')).not.toBeNull();
    expect(el.querySelector('sfl-filter-bar')).not.toBeNull();
    expect(views[3].getAttribute('aria-checked')).toBe('true');
  });

  it('the season: a column per game oldest first, a press shows the game, records and medals', () => {
    const el = open('season');
    const columns = [
      ...el.querySelectorAll<HTMLButtonElement>('[data-column]'),
    ];
    expect(columns.map(c => text(c.querySelector('.score')))).toEqual([
      '2:1',
      '0:4',
    ]);
    // The newest game is open first
    expect(text(el.querySelector('[data-picked]'))).toContain('Game 2');
    columns[0].click();
    el.fixture.detectChanges();
    expect(text(el.querySelector('[data-picked]'))).toContain('Game 1,');
    expect(columns[0].getAttribute('aria-pressed')).toBe('true');
    expect(columns[0].getAttribute('aria-label')).toContain(
      'Team Otter 2:1 Team Wolf',
    );
    const records = [...el.querySelectorAll('.record')].map(text);
    expect(records[0]).toMatch(/^0:4 ?Biggest win/);
    expect(records[1]).toMatch(/^2:1 ?Best comeback/);
    expect(records[2]).toMatch(/^0:4 ?Highest score/);
    expect(text(el.querySelector('[data-tally]'))).toContain('MVP medalsOtter');
  });

  /** The look before S10.220, under its flag switched off. */
  const columnsOfLead = () =>
    vi
      .spyOn(FeatureService.prototype, 'isOn')
      .mockImplementation(key => key !== 'FF_PUBLIC_GAMES_LADDER');
  afterEach(() => vi.restoreAllMocks());

  it('the course is a line of each team, a goal is a point of the team it counts for (S10.220)', () => {
    const header = { ...goal(3, 'T1', 'p1'), kind: 'head' };
    const won = {
      ...games[1],
      metadata: { ...games[1].metadata, scoreFirstDraft: 3 },
      events: [goal(1, 'T2', 'p2'), goal(2, 'T1', 'p1'), header],
    };
    const el = render([won, games[1]], false, undefined, 'goals');
    const [hero, small] = el.querySelectorAll('[data-course]');
    const colors = (card: Element) =>
      [...card.querySelectorAll<HTMLElement>('[data-goal]')].map(g =>
        g.style.getPropertyValue('--team'),
      );
    const [red, yellow] = ['var(--sfl-team-red)', 'var(--sfl-team-yellow)'];
    expect(colors(hero)).toEqual([yellow, red, red]);
    expect(colors(small)).toEqual([yellow, red, red]);
    expect([...hero.querySelectorAll('[data-scorer]')].map(text)).toEqual([
      'Wolf',
      'Otter',
      'Otter header, +2',
    ]);
    expect(small.querySelector('[data-scorer]')).toBeNull();
    expect(hero.querySelector('[data-half-time]')).not.toBeNull();
    expect(
      hero
        .querySelector('[role="img"][aria-label]')!
        .getAttribute('aria-label'),
    ).toBe(
      'The course of the score: Wolf 0:1, Otter 1:1, Otter (header, +2) 3:1',
    );
    expect(text(el.querySelector('.how'))).toContain('its own line');
    expect(el.querySelector('sfl-course-chart')).toBeNull();
  });

  it('names that do not fit give way to numbers with a list of names (S10.220)', () => {
    let measured: (entries: { contentRect: { width: number } }[]) => void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(call: typeof measured) {
          measured = call;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      const el = render([games[1]], false, undefined, 'goals');
      TestBed.tick();
      const numbered = (width: number) => {
        measured([{ contentRect: { width } }]);
        el.fixture.detectChanges();
        return !!el.querySelector('sfl-course-ladder .many');
      };
      expect(numbered(1000)).toBe(false);
      expect(numbered(120)).toBe(true);
      expect(
        [...el.querySelectorAll('sfl-course-ladder li')].map(text),
      ).toEqual(['1Wolf', '2Otter', '3Otter']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the course as columns: a step per goal with its score in words; without the order it says so', () => {
    columnsOfLead();
    const el = open('goals');
    const cards = [...el.querySelectorAll('[data-course]')];
    expect(text(cards[0])).toContain(
      'The order of the goals of this game is not known.',
    );
    expect(cards[1].querySelectorAll('[data-step]')).toHaveLength(3);
    expect(
      cards[1]
        .querySelector('[role="img"][aria-label]')!
        .getAttribute('aria-label'),
    ).toBe('The course of the score: Wolf 0:1, Otter 1:1, Otter 2:1');
  });

  it('the scorer keeps the colour of the own team when the other one is still ahead (S10.221)', () => {
    const cut = {
      ...games[1],
      metadata: {
        ...games[1].metadata,
        scoreFirstDraft: 4,
        scoreSecondDraft: 2,
      },
      events: [
        ...[1, 2, 3, 4].map(n => goal(n, 'T1', 'p1')),
        { ...goal(5, 'T2', 'p2'), kind: 'head' },
      ],
    };
    columnsOfLead();
    const el = render([cut], false, undefined, 'goals');
    const step = [...el.querySelectorAll('[data-step]')].at(-1)!;
    // Honda is ahead, so the step is red; Wolf of the yellow team stands on yellow
    expect(step.querySelector<HTMLElement>('.bar')!.style.background).toBe(
      'var(--sfl-team-red)',
    );
    const who = step.querySelector<HTMLElement>('.who')!;
    expect(text(who)).toContain('Wolf');
    expect(who.style.getPropertyValue('--plate')).toBe(
      'var(--sfl-team-yellow)',
    );
    expect(who.style.color).toBe('var(--sfl-on-team-yellow)');
    const rows = [...el.querySelectorAll<HTMLElement>('.named li')];
    expect(rows.map(r => r.style.getPropertyValue('--team'))).toEqual([
      ...Array(4).fill('var(--sfl-team-red)'),
      'var(--sfl-team-yellow)',
    ]);
  });

  it.each([
    ['', '[data-poster]'],
    ['season', '[data-column]'],
    ['goals', '[data-course]'],
  ])('the boards of "%s" are dark in the light theme too', (view, item) => {
    const el = open(view);
    expect(el.querySelector(item)).not.toBeNull();
    for (const one of el.querySelectorAll(item))
      expect(
        one.closest('[data-theme="dark"]') ??
          one.querySelector(':scope > [data-theme="dark"]'),
      ).not.toBeNull();
  });

  it('the view of the season asks no portions: it has the whole season already', () => {
    const observe = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = observe;
        disconnect() {}
      },
    );
    try {
      open('season');
      TestBed.tick();
      expect(observe).not.toHaveBeenCalled();
      open('');
      TestBed.tick();
      expect(observe).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('names that do not fit the steps of a phone give way to numbers with a list', () => {
    columnsOfLead();
    const long = {
      ...games[1],
      events: Array.from({ length: 20 }, (_, i) => goal(i + 1, 'T1', 'p1')),
      metadata: {
        scoreFirstDraft: 20,
        scoreSecondDraft: 0,
        captainFirstDraft: 'p1',
        mvpListIds: [],
      },
    };
    const many = (list: unknown[]) =>
      render(list, false, undefined, 'goals').querySelector('.named.many');
    expect(many([long])?.querySelectorAll('li')).toHaveLength(20);
    expect(many([games[1]])).toBeNull();
  });
});

describe('the list of games in another language (S10.210)', () => {
  afterEach(() => showLanguage('en'));

  it('a chosen filter and the view stay when the language changes', async () => {
    const el = render([game(1, 'published'), game(2, 'published')]);
    const result = () =>
      el.querySelectorAll<HTMLSelectElement>(
        'sfl-ready-filters [role="group"] select',
      )[1];
    result().value = 'more';
    result().dispatchEvent(new Event('change'));
    showLanguage('ru');
    await loadTexts('ru');
    el.fixture.detectChanges();
    expect(el.querySelector('h1')?.textContent).toContain('Матчи');
    expect(result().value).toBe('more');
    expect(result().selectedOptions[0].textContent?.trim()).toBe(
      'Исход: разница в два и больше',
    );
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(el.querySelector('tbody')?.textContent).toContain('Матч 2');
  });
});

describe('the friendly games in the list (S10.228)', () => {
  // The Saturday of game 4 and the day after it
  const saturday = game(4, 'published');
  const day = new Date(saturdaysOfSeason(season)[3].getTime() + 86_400_000);
  const friendly = {
    ...game(
      Number(day.toISOString().slice(0, 10).replaceAll('-', '')),
      'published',
    ),
    id: 'f',
    kind: 'friendly',
    playedAt: day,
  };
  const games = [game(5, 'published'), friendly, saturday];

  it('stand between the Saturdays by their day, with a name for a number', () => {
    const el = render(games);
    const rows = [...el.querySelectorAll('tbody tr')].map(r =>
      r.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Game 5');
    expect(rows[1]).toContain('Friendly game');
    expect(rows[2]).toContain('Game 4');
    expect(
      [...el.querySelectorAll('tbody a')].some(a =>
        a.getAttribute('href')?.endsWith(`/${friendly.number}`),
      ),
    ).toBe(true);
    expect(el.textContent).not.toContain(`Game ${friendly.number}`);
  });

  it('a poster names it too', () => {
    const el = render(games, false, undefined, 'posters');
    expect(el.textContent).toContain('Friendly game');
    expect(el.textContent).not.toContain(`Game ${friendly.number}`);
  });

  it('the view Goals has none of them', () => {
    const el = render(games, false, undefined, 'goals');
    expect(el.innerHTML).not.toContain(String(friendly.number));
    expect(el.textContent).not.toContain('Friendly game');
  });
});

describe('the unexpected wins (S10.238)', () => {
  const won = (number: number, winnerExpected: number) => {
    const g = game(number, 'published');
    return {
      ...g,
      metadata: { ...g.metadata, forecast: { winnerExpected } },
    };
  };
  const games = [won(3, 31), won(2, 38)];
  const tick = (el: ReturnType<typeof render>) => {
    const box = el.querySelector<HTMLInputElement>(
      '[data-testid="upsets"] input',
    )!;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    el.fixture.detectChanges();
  };

  it.each(['posters', 'table'])('%s: only such a game is marked', view => {
    const el = render(games, false, undefined, view);
    const marks = [...el.querySelectorAll('[data-upset]')].map(m =>
      m.textContent?.trim(),
    );
    expect(marks).toEqual(['Unexpected win, forecast 31%']);
  });

  it('the tick asks the server for them alone', () => {
    const el = render(games);
    tick(el);
    expect(el.findPublished).toHaveBeenLastCalledWith(
      season,
      0,
      10,
      false,
      'all',
      true,
    );
  });

  it('a season without them says so and what they are', () => {
    const find = vi.fn((...args: unknown[]) => of(args[5] ? [] : games));
    const el = render(games, false, find as never);
    tick(el);
    expect(el.textContent).toContain('No unexpected wins in');
    expect(el.textContent).toContain('37% or less');
  });

  it('the view Season shows the whole season and has no tick', () => {
    const el = render(games, false, undefined, 'season');
    expect(el.querySelector('[data-testid="upsets"]')).toBeNull();
  });

  it('without the flag there is no mark and no tick', () => {
    const spy = vi
      .spyOn(FeatureService.prototype, 'isOn')
      .mockImplementation(name => name !== 'FF_PUBLIC_GAMES_UPSETS');
    const el = render(games);
    spy.mockRestore();
    expect(el.querySelector('[data-upset], [data-testid="upsets"]')).toBeNull();
  });
});
