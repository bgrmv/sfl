import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { CommentsService } from '@entities/comment';
import { GameService, GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { GameBoardPageComponent } from './game-board.page';

const stat = (playerId: string, teamId: string, over = {}) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
  isCaptain: false,
  isMVP: false,
  isDual: false,
  position: 'MID',
  ...over,
});

const game = (events?: unknown[]) => ({
  id: 'g1',
  number: 7,
  season: 2026,
  status: 'published',
  playedAt: new Date(2026, 10, 14),
  kornatovskyNote: '',
  description: '',
  teams: [
    { id: 'T1', name: 'BMW' },
    { id: 'T2', name: 'HONDA' },
  ],
  statistics: [
    stat('a', 'T1', { goalsByHead: 1, goalsByFoot: 1, isCaptain: true }),
    stat('b', 'T1', { assists: 1 }),
    stat('c', 'T1', { assists: 1 }),
    stat('x', 'T2', { goalsByPenalty: 1, isCaptain: true }),
  ],
  metadata: {
    scoreFirstDraft: 3,
    scoreSecondDraft: 1,
    captainFirstDraft: 'a',
    captainSecondDraft: 'x',
    mvpListIds: [],
  },
  ...(events ? { events } : {}),
});

function render(
  g: ReturnType<typeof game>,
  staff = false,
  season = '2026',
  duel: (season: number, number: number) => unknown = () => of(null),
  initGamesStore = vi.fn(),
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      {
        provide: AuthService,
        useValue: { can: () => staff, user: () => null },
      },
    ],
  });
  TestBed.overrideComponent(GameBoardPageComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: { duel } },
        {
          provide: GamesStore,
          useValue: {
            loading: signal(false),
            error: signal(null),
            initGamesStore,
            gamesEntities: signal([g]),
          },
        },
        { provide: PlayersService, useValue: {} },
        {
          provide: PlayersStore,
          useValue: {
            loading: signal(false),
            playersEntities: signal(
              ['a', 'b', 'c', 'x'].map(id => ({
                id,
                displayName: id.toUpperCase(),
                number: id === 'a' ? 65 : null,
                ...(id === 'b' && { fanGames: { career: 3, seasons: {} } }),
                user: id === 'b' ? { deceased: true } : {},
              })),
            ),
          },
        },
        { provide: MediaService, useValue: { find: () => of([]) } },
        { provide: CommentsService, useValue: { find: () => of([]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(GameBoardPageComponent);
  fixture.componentRef.setInput('season', season);
  fixture.componentRef.setInput('number', String(g.number));
  fixture.detectChanges();
  // The answer of the duel comes with an effect
  TestBed.tick();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('the ribbon of the people who died (S8.32)', () => {
  it('stands in the squad, at the fan and at the author of the story', () => {
    const el = render({
      ...game(),
      description: 'A windy day',
      storyAuthor: 'Ivo',
      storyAuthorDeceased: true,
      fans: [
        { name: 'Zane O.', playerId: null, deceased: true },
        { name: 'Ann', playerId: null },
      ],
    } as never);
    const marks = (selector: string) =>
      el.querySelectorAll(`${selector} [data-memorial]`).length;
    expect(marks('[data-squad]')).toBe(1);
    expect(marks('[data-fans]')).toBe(1);
    expect(marks('[data-story-author]')).toBe(1);
  });
});

describe('GameBoardPageComponent: the goals', () => {
  it('names the season by both years in the path and under the title (S10.97)', () => {
    const el = render(game());
    expect(el.textContent).toMatch(/Games\s*\/\s*S25\/26\s*\/\s*Game/);
    expect(el.textContent).toContain('Season S25/26');
    expect(el.textContent).not.toContain('Season 2026');
  });

  it('shows the goals in the order they were scored, with the score after each and the weight of the assist', () => {
    const el = render(
      game([
        { n: 1, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
        { n: 2, kind: 'penalty', teamId: 'T2', authorId: 'x', assistIds: [] },
        { n: 3, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: ['c'] },
      ]),
    );

    const rows = [
      ...el.querySelectorAll(
        'ol[aria-label="Goals in the order they were scored"] li',
      ),
    ].map(li => li.textContent?.replace(/\s+/g, ' ').trim());
    // The teams by their captains; a header weighs 2, so the first goal is also the winning one
    expect(rows).toEqual([
      '2 : 0 65 Team A A +2 points for the author header · assist B ×2 counts double First goal Winning goal',
      '2 : 1 Team X X +1 points for the author penalty',
      '3 : 1 65 Team A A +1 points for the author goal · assist C',
    ]);
    expect(el.textContent).not.toContain('The order of goals is not recorded');
  });

  it('a game without the order shows the scorers and says the order is not recorded', () => {
    const el = render(game());

    expect(
      el.querySelector('ol[aria-label="Goals in the order they were scored"]'),
    ).toBeNull();
    expect(el.textContent).toContain('The order of goals is not recorded');
    expect(el.textContent).toContain('1 goal · 1 header');
  });
});

describe('GameBoardPageComponent: the report (S10.97, S10.101)', () => {
  it('names the teams by their captains on the scoreboard and the squads', () => {
    const el = render(game());
    expect(el.textContent).toContain('Team A');
    expect(el.textContent).toContain('Team X');
    expect(el.textContent).not.toContain('BMW');
  });

  it('the squads show the number of the pick, the first draft 1, 3…; the captain without one (S10.139)', () => {
    const el = render(game());
    const first = el.querySelector('[data-squad]')!;
    expect(
      [...first.querySelectorAll('[data-pick]')].map(td =>
        td.textContent!.trim(),
      ),
    ).toEqual(['pick 1', 'pick 3']);
    expect(first.querySelector('li')?.textContent).toContain(', Captain');
  });

  it('the squads show the tile of the position with its full name from S26/27 (S10.28)', () => {
    const g = { ...game(), season: 2027 };
    g.statistics = g.statistics.map(s =>
      s.playerId === 'a' ? { ...s, position: 'DEF', positionDetail: 'SEA' } : s,
    );
    const el = render(g, false, '2027');
    const badge = el.querySelector('[data-squad] sfl-position-badge')!;
    expect(
      badge.querySelector('sfl-position-tile')?.getAttribute('data-code'),
    ).toBe('DS');
    expect(badge.textContent).toContain('Sea defender');
  });

  it('lists the MVPs with their medals, gold first; the hint no longer gives MVP to the leaders', () => {
    const g = game();
    g.statistics = g.statistics.map(s =>
      s.playerId === 'b'
        ? { ...s, isMVP: true, mvpPlace: 2 }
        : s.playerId === 'x'
          ? { ...s, isMVP: true, mvpPlace: 1 }
          : s,
    ) as typeof g.statistics;
    g.metadata.mvpListIds = ['b', 'x'] as never;
    const el = render(g);

    const items = [...el.querySelectorAll('li[data-medal]')];
    expect(items.map(li => li.getAttribute('data-medal'))).toEqual(['1', '2']);
    expect(items[0].textContent).toContain('Gold MVP');
    expect(el.textContent).not.toContain('leader by assists. A tie');
  });
});

describe('GameBoardPageComponent: the board (S10.182)', () => {
  const events = [
    { n: 1, kind: 'penalty', teamId: 'T2', authorId: 'x', assistIds: [] },
    { n: 2, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
    { n: 3, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: ['c'] },
  ];
  const squash = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, ' ').trim();

  it('the board has the MVPs with what they did and the facts of the game', () => {
    const g = game(events);
    Object.assign(g.metadata, { mvpListIds: ['a'] });
    const board = render(g).querySelector('sfl-scoreboard')!;
    expect(squash(board.querySelector('[data-mvp] li'))).toContain(
      '2 goals, scored the winning goal',
    );
    expect([...board.querySelectorAll('[data-facts] li')].map(squash)).toEqual([
      'Comeback from 0:1',
      '3 goals',
    ]);
  });

  it('the shirts have the numbers of the captains, a plain one without a number', () => {
    const shirts = [
      ...render(game()).querySelectorAll('sfl-scoreboard sfl-shirt'),
    ];
    expect(shirts.map(s => squash(s.querySelector('.number')))).toEqual([
      '65',
      undefined,
    ]);
  });

  it('a card of the squad says what the player did, nothing when he did nothing', () => {
    const g = game();
    g.statistics.push(stat('d', 'T2'));
    const cards = [...render(g).querySelectorAll('[data-squad] li')];
    expect(cards.map(c => squash(c.querySelector('[data-did]')))).toEqual([
      '2 goals',
      '1 assist',
      '1 assist',
      '1 goal',
      undefined,
    ]);
  });
});

describe('GameBoardPageComponent: a game that is not published (S10.164)', () => {
  // The server gives such a game only to those who confirm games; a visitor gets a placeholder
  const wizard = (el: HTMLElement) =>
    [...el.querySelectorAll('a')].filter(
      a => a.getAttribute('href') === '/admin/wizard/2026/7',
    );

  it.each([
    ['draft', 'Draft'],
    ['review', 'On review'],
  ])('a game in %s opens with the mark "%s"', (status, label) => {
    const asked = vi.fn(() => of(null));
    const el = render(
      { ...game(), status, playedAt: new Date(2020, 1, 1) } as never,
      true,
      '2026',
      asked,
    );
    const mark = el.querySelector('[data-unpublished]')!;
    expect(mark.querySelector('[data-stage]')?.textContent?.trim()).toBe(label);
    expect(mark.textContent).toContain('Visitors do not see this game');
    expect(el.querySelector('sfl-scoreboard')).not.toBeNull();
    expect(el.querySelectorAll('[data-squad]').length).toBe(2);
    expect(el.textContent).not.toContain('Game not found');
    expect(wizard(el).length).toBe(1);
    // The server takes comments to published games only (S13.7) and tells no duel of a past draft
    expect(el.querySelector('sfl-game-comments')).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('who confirms but does not edit reads the game without the wizard', () => {
    const el = render({ ...game(), status: 'review' } as never, false);
    expect(el.querySelector('sfl-scoreboard')).not.toBeNull();
    expect(wizard(el)).toEqual([]);
  });

  it('a published game has no mark and takes comments', () => {
    const el = render(game(), true);
    expect(el.querySelector('[data-unpublished]')).toBeNull();
    expect(el.querySelector('sfl-game-comments')).not.toBeNull();
  });

  it('a visitor, who gets no such game from the server, sees no trace of it', () => {
    const el = render({
      ...game(),
      status: 'furture',
      statistics: [],
      playedAt: new Date(2020, 1, 1),
    } as never);
    expect(el.textContent).toContain('This Saturday has no game yet');
    expect(el.querySelector('[data-unpublished]')).toBeNull();
    expect(el.querySelector('sfl-scoreboard')).toBeNull();
  });

  it('a game without squads says it is empty, a skipped week says so', () => {
    const empty = render(
      { ...game(), status: 'draft', statistics: [] } as never,
      true,
    );
    expect(empty.textContent).toContain('Nothing is filled in yet');
    expect(empty.querySelector('sfl-scoreboard')).toBeNull();
    expect(wizard(empty).length).toBe(1);

    const skipped = render(
      { ...game(), status: 'skipped', statistics: [] } as never,
      true,
    );
    expect(skipped.textContent).toContain('No game was played this Saturday');
  });
});

describe('GameBoardPageComponent: the halves (S10.104)', () => {
  it('with the half-time the feed is cut by halves with the score of each half', () => {
    const g = {
      ...game([
        { n: 1, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: [] },
        { n: 2, kind: 'penalty', teamId: 'T2', authorId: 'x', assistIds: [] },
        { n: 3, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
      ]),
      halfTimeAfter: 1,
    };
    const el = render(g as never);
    const halves = [...el.querySelectorAll('[data-halves] section')];
    expect(halves.map(h => h.getAttribute('aria-label'))).toEqual([
      '1st half',
      '2nd half',
    ]);
    expect(halves.map(h => h.querySelectorAll('li').length)).toEqual([1, 2]);
    expect(
      el.querySelector('[data-halves-score]')?.textContent?.replace(/\s+/g, ''),
    ).toBe('1sthalf1:02ndhalf2:1');
  });
});

describe('GameBoardPageComponent: the course of the game (S10.150)', () => {
  const events = [
    { n: 1, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
    { n: 2, kind: 'penalty', teamId: 'T2', authorId: 'x', assistIds: [] },
    { n: 3, kind: 'goal', teamId: 'T1', authorId: 'a', assistIds: ['c'] },
  ];
  const chart = (el: HTMLElement, tag: string) =>
    el.querySelector(`${tag} [role="img"]`)?.getAttribute('aria-label');

  it('the charts say in words what they draw', () => {
    const el = render({ ...game(events), halfTimeAfter: 1 } as never);
    expect(chart(el, 'sfl-score-steps')).toBe(
      'Team A against Team X, the score after each goal: 2 : 0, Half-time, 2 : 1, 3 : 1',
    );
    expect(chart(el, 'sfl-paired-bars')).toBe(
      'Goals by kind, Team A and Team X: Goal 1 and 0, Header 1 and 0, Penalty 0 and 1',
    );
  });

  it('without the order there is no course of the score, the kinds come from the totals', () => {
    const el = render(game());
    expect(el.querySelector('sfl-score-steps')).toBeNull();
    expect(el.querySelector('sfl-paired-bars')).not.toBeNull();
  });

  it('the sections go: the feed of goals, course of the score, kinds, squads, comments; no MVP, no block', () => {
    const el = render(game(events));
    const titles = [...el.querySelectorAll('sfl-section > section')].map(s =>
      s.getAttribute('aria-label'),
    );
    expect(titles.filter(t => t !== 'Line-up map')).toEqual([
      'How it went',
      'Course of the score',
      'Goals by kind',
      'Draft and squads',
      'Comments',
    ]);
    expect(el.querySelector('[data-mvp]')).toBeNull();
  });

  it('an MVP explains himself in a hint, never as set by hand', () => {
    const g = game(events);
    Object.assign(g.metadata, { mvpListIds: ['a'], mvpByGoalsIds: ['a'] });
    const el = render(g);
    const item = el.querySelector('[data-mvp] li')!;
    expect(item.querySelector('[role="tooltip"]')?.textContent?.trim()).toBe(
      'Leader by goals',
    );
    expect(el.textContent).not.toContain('by hand');
  });
});

describe('GameBoardPageComponent: the forecast and the duel (S10.149)', () => {
  const side = (over = {}) => ({
    games: 5,
    points: 20,
    captainGames: 2,
    captainPoints: 8,
    won: 1,
    draws: 0,
    lost: 1,
    rate: 50,
    form: ['W', 'L'],
    winStreak: 1,
    ...over,
  });
  const systemDuel = (over = {}) => ({
    a: side(),
    b: side({ captainPoints: 5 }),
    difference: 3,
    meetings: { games: 2, aWins: 1, draws: 0, bWins: 1 },
    ...over,
  });
  const duel = (over = {}) => ({
    season: 2026,
    number: 7,
    playedAt: '2026-11-14T10:00:00.000Z',
    upcoming: false,
    captains: [
      { playerId: 'a', color: 'YELLOW' },
      { playerId: 'x', color: 'RED' },
    ],
    ancient: systemDuel(),
    ...over,
  });
  const text = (el: Element | null) =>
    el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const titles = (el: HTMLElement) =>
    [...el.querySelectorAll('sfl-section > section')].map(s =>
      s.getAttribute('aria-label'),
    );
  const ahead = (over = {}) => ({
    ...game(),
    status: 'furture',
    playedAt: new Date(Date.now() + 3 * 86_400_000),
    ...over,
  });

  it('the forecast stands before the goals, the duel before the squads', () => {
    const g = game();
    Object.assign(g.metadata, {
      forecast: { ancient: { expected: [58, 42], real: [70, 30] } },
    });
    const asked = vi.fn(() => of(duel()));
    const el = render(g, false, '2026', asked);

    expect(asked).toHaveBeenCalledExactlyOnceWith(2026, 7);
    const order = titles(el);
    expect(order.indexOf('Forecast and reality')).toBe(
      order.indexOf('How it went') - 1,
    );
    expect(order.indexOf('Captains duel')).toBeLessThan(
      order.indexOf('Draft and squads'),
    );
    expect(text(el.querySelector('[data-expected]'))).toContain(
      'Team A 58% 42% Team X',
    );
    expect(text(el.querySelector('[data-real]'))).toContain(
      'Team A 70% 30% Team X',
    );
    expect(text(el.querySelector('[data-difference]'))).toBe(
      'A leads by 3 captain points over all time',
    );
  });

  it('the points, the unexpected win and the squads stand with the percents (S10.237)', () => {
    const g = game();
    Object.assign(g.metadata, {
      forecast: {
        ancient: {
          expected: [30, 70],
          real: [70, 30],
          points: { expected: [9.5, 16.3], real: [20, 13] },
          squads: {
            goals: [5, 7.5],
            conceded: [4, 5],
            plusMinus: [-0.5, 0.5],
            balance: [0, 0],
          },
        },
        winnerExpected: 30,
      },
    });
    const el = render(g, false, '2026', () => of(duel()));

    expect(text(el.querySelector('[data-expected] .points'))).toBe(
      'Expected points: 9.5 and 16.3',
    );
    expect(text(el.querySelector('[data-real] .points'))).toBe(
      'Points made: 20 and 13',
    );
    expect(text(el.querySelector('[data-upset]'))).toBe(
      'Unexpected win The forecast by Ancient gave the winner 30%.',
    );
    const rows = [...el.querySelectorAll('[data-squads] tbody tr')];
    expect(text(rows[0])).toBe('9.5 Expected points gap 6.8 16.3');
    expect(rows.map(r => text(r.querySelector('.k-best')))).toEqual([
      '16.3',
      '7.5',
      '4.00',
      '+0.50',
      '',
    ]);
  });

  it('a game without a snapshot and without an answer has neither block', () => {
    const el = render(game());
    expect(titles(el)).not.toContain('Forecast and reality');
    expect(titles(el)).not.toContain('Captains duel');
    expect(el.querySelector('sfl-scoreboard')).not.toBeNull();
  });

  it('a game ahead with captains is announced to everybody', () => {
    const el = render(ahead() as never, false, '2026', () =>
      of(duel({ upcoming: true, expected: { ancient: [55, 45] } })),
    );
    expect(titles(el)).toEqual(['Forecast', 'Captains duel']);
    expect(text(el.querySelector('[data-upcoming]'))).toContain('A and X');
    expect(el.querySelector('[data-real]')).toBeNull();
    expect(el.textContent).not.toContain('Game not found');
  });

  it('a draft ahead is announced to the staff too, until its goals are entered (S10.164)', () => {
    const answer = () => of(duel({ upcoming: true }));
    const noGoals = game().statistics.map(s => ({
      ...s,
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByPenalty: 0,
    }));
    const planned = render(
      ahead({ status: 'draft', statistics: noGoals }) as never,
      true,
      '2026',
      answer,
    );
    expect(planned.querySelector('[data-upcoming]')).not.toBeNull();
    expect(planned.querySelector('sfl-scoreboard')).toBeNull();

    const played = render(
      ahead({ status: 'draft' }) as never,
      true,
      '2026',
      answer,
    );
    expect(played.querySelector('[data-upcoming]')).toBeNull();
    expect(played.querySelector('sfl-scoreboard')).not.toBeNull();
  });

  it('without squads the announcement has no forecast; a debutant is not 0 points', () => {
    const el = render(ahead() as never, false, '2026', () =>
      of(
        duel({
          upcoming: true,
          ancient: systemDuel({
            b: null,
            difference: null,
            meetings: { games: 0, aWins: 0, draws: 0, bWins: 0 },
          }),
        }),
      ),
    );
    expect(titles(el)).toEqual(['Captains duel']);
    expect(text(el.querySelector('[data-newcomer]'))).toContain(
      'X has no published games',
    );
    expect(text(el.querySelector('sfl-captains-duel tbody tr'))).toBe(
      '20Points—',
    );
  });

  it('a Saturday ahead without captains is as before; a past one is not asked', () => {
    expect(render(ahead() as never).textContent).toContain('Game not found');
    const asked = vi.fn(() => of(null));
    const el = render(
      ahead({ playedAt: new Date(2020, 1, 1) }) as never,
      false,
      '2026',
      asked,
    );
    expect(asked).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Game not found');
  });

  it('a failed request of the duel leaves the game on the page', () => {
    const el = render(game(), false, '2026', () =>
      throwError(() => new Error('down')),
    );
    expect(el.querySelector('sfl-scoreboard')).not.toBeNull();
    expect(titles(el)).not.toContain('Captains duel');
  });
});

describe('GameBoardPageComponent: the fans (S10.141)', () => {
  it('lists the fans with the scarf: a player links to his page, anyone else is text', () => {
    const el = render({
      ...game(),
      fans: [
        { userId: 'u-b', name: 'b-old', playerId: 'b' },
        { userId: 'u-g', name: 'Anna O.', playerId: null },
      ],
    } as never);
    expect(el.querySelectorAll('[data-fans] [data-fan-mark]').length).toBe(2);
    const items = [...el.querySelectorAll('[data-fans] li')];
    expect(items.map(li => li.querySelector('b')?.textContent)).toEqual([
      'B',
      'Anna O.',
    ]);
    // How often he came, when the list of players knows it (S10.182)
    expect(items[0].textContent).toContain('Fan · 3 games');
    expect(items[1].textContent).not.toContain('games');
    expect(items[0].querySelector('a')?.getAttribute('href')).toBe(
      '/players/b',
    );
    expect(items[1].querySelector('a')).toBeNull();
  });

  it('a game without fans has no block of fans', () => {
    expect(render(game()).querySelector('[data-fans]')).toBeNull();
  });
});

describe('GameBoardPageComponent: no game to show (S8.5)', () => {
  function open(
    number: string,
    games: { error?: string; list?: ReturnType<typeof game>[] } = {},
    season = '2026',
  ) {
    TestBed.resetTestingModule();
    const initGamesStore = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        {
          provide: AuthService,
          useValue: { can: () => false, user: () => null },
        },
      ],
    });
    TestBed.overrideComponent(GameBoardPageComponent, {
      set: {
        providers: [
          { provide: GameService, useValue: { duel: () => of(null) } },
          {
            provide: GamesStore,
            useValue: {
              loading: signal(false),
              error: signal(games.error ?? null),
              initGamesStore,
              gamesEntities: signal(games.list ?? []),
            },
          },
          { provide: PlayersService, useValue: {} },
          {
            provide: PlayersStore,
            useValue: { loading: signal(false), playersEntities: signal([]) },
          },
          { provide: MediaService, useValue: { find: () => of([]) } },
          { provide: CommentsService, useValue: { find: () => of([]) } },
        ],
      },
    });
    const fixture = TestBed.createComponent(GameBoardPageComponent);
    fixture.componentRef.setInput('season', season);
    fixture.componentRef.setInput('number', number);
    fixture.detectChanges();
    return { el: fixture.nativeElement as HTMLElement, initGamesStore };
  }

  it('a number without a game says not found and leads to the list', () => {
    const { el } = open('999');
    expect(el.textContent).toContain('Game not found');
    expect(el.querySelector('sfl-state a[href="/games"]')).not.toBeNull();
  });

  it('an address that is not a number says not found, without links to Game NaN', () => {
    for (const { el } of [open('abc'), open('7', {}, 'abc')]) {
      expect(el.textContent).toContain('Game not found');
      expect(el.textContent).not.toContain('NaN');
      expect(el.querySelector('a[href*="/games/details/"]')).toBeNull();
    }
  });

  it('a failed request is an error with a retry, not a missing game', () => {
    const { el, initGamesStore } = open('7', { error: 'No connection' });
    expect(el.textContent).not.toContain('Game not found');
    expect(el.querySelector('sfl-state[data-kind="error"]')).not.toBeNull();

    initGamesStore.mockClear();
    el.querySelector<HTMLButtonElement>('sfl-state button')!.click();
    expect(initGamesStore).toHaveBeenCalledWith({ season: 2026 });
  });

  it('a failed request does not leave a game of the previous season on the page', () => {
    const { el } = open('7', { error: 'No connection', list: [game()] });
    expect(el.querySelector('sfl-scoreboard')).toBeNull();
  });
});

describe('GameBoardPageComponent: the story of the game (S10.39)', () => {
  const long =
    'It rained from the first minute.\n\n' +
    'The pitch turned into a pond. '.repeat(30) +
    '\n\nThe last goal came in the dark.';
  const withStory = (description: string, over = {}) => ({
    ...game(),
    description,
    ...over,
  });
  const block = (el: HTMLElement) =>
    el.querySelector<HTMLElement>('section[aria-label="Story of the game"]');
  const toggle = (el: HTMLElement) =>
    block(el)?.querySelector<HTMLButtonElement>('button') ?? null;

  it('no story, no block; the notes of the staff and the review never take its place', () => {
    const el = render(
      withStory('', {
        staffNote: 'Ask Nik about the 2nd goal',
        kornatovskyNote: 'The text of the review',
      }),
    );
    expect(block(el)).toBeNull();
    expect(el.textContent).not.toContain('Ask Nik');
    expect(el.textContent).not.toContain('The text of the review');
  });

  it('a short story is shown whole, by paragraphs, with its author and no button', () => {
    const el = render(
      withStory('A windy day.\n\nA late winner.', {
        storyAuthor: 'Ivo Petrov',
        storyAuthorPlayerId: 'ivo',
      }),
    );
    expect(
      [...block(el)!.querySelectorAll('[data-story] p')].map(p =>
        p.textContent?.trim(),
      ),
    ).toEqual(['A windy day.', 'A late winner.']);
    expect(
      block(el)!.querySelector('[data-story-author]')?.textContent,
    ).toMatch(/Written by\s+Ivo Petrov/);
    expect(
      block(el)!
        .querySelector('[data-story-author] sfl-person-name')
        ?.textContent?.trim(),
    ).toBe('Ivo Petrov');
    expect(toggle(el)).toBeNull();
  });

  it('a long story shows its beginning and opens whole by a button, and closes again', () => {
    const el = render(withStory(long));
    const button = toggle(el)!;
    expect(button.textContent?.trim()).toBe('Read the whole story');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(block(el)!.textContent).not.toContain('came in the dark');

    button.click();
    TestBed.tick();
    expect(block(el)!.textContent).toContain('came in the dark');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent?.trim()).toBe('Show less');

    button.click();
    TestBed.tick();
    expect(block(el)!.textContent).not.toContain('came in the dark');
  });

  it('markup and links in the story are only text', () => {
    const el = render(
      withStory('<img src=x onerror=alert(1)> <b>bold</b> https://example.com'),
    );
    const story = block(el)!.querySelector('[data-story]')!;
    expect(story.querySelectorAll('img, b, a')).toHaveLength(0);
    expect(story.textContent).toContain('<b>bold</b> https://example.com');
  });
});

describe('the page of a friendly game (S10.228)', () => {
  const friendly = {
    ...game([
      { n: 1, kind: 'head', teamId: 'T1', authorId: 'a', assistIds: ['b'] },
    ]),
    number: 20261014,
    kind: 'friendly',
    season: 2027,
  };

  it('opens by its day: the game alone, without the duel, points and neighbours', () => {
    const duel = vi.fn(() => of(null));
    const init = vi.fn();
    const el = render(friendly, false, '2027', duel, init);
    expect(init).toHaveBeenCalledWith({ season: 2027, number: 20261014 });
    expect(duel).not.toHaveBeenCalled();
    expect(el.querySelector('h1')?.textContent).toContain('Friendly game');
    expect(el.querySelector('[data-friendly]')?.textContent).toContain(
      'do not count in the league',
    );
    expect(el.querySelector('sfl-goal-legend')).toBeNull();
    expect(el.querySelector('sfl-game-forecast')).toBeNull();
    expect(el.textContent).not.toContain('20261014');
    expect(el.textContent).not.toMatch(/order of goals is not recorded/);
  });

  it('an invited player is named and marked, without a page of his own', () => {
    const withInvited = (playerId: string | null) => {
      const view = {
        ...friendly,
        events: [],
        metadata: { ...friendly.metadata, mvpListIds: ['guest'] },
        statistics: [
          ...friendly.statistics,
          { ...friendly.statistics[0], playerId: 'guest', isCaptain: false },
        ],
        invited: [{ id: 'guest', name: 'Juris Ozols', playerId }],
      };
      TestBed.resetTestingModule();
      return render(view as never, false, '2027');
    };
    const el = withInvited(null);
    const card = [...el.querySelectorAll('.cards li')].find(li =>
      li.textContent?.includes('Juris Ozols'),
    )!;
    expect(card.textContent).toContain('Invited');
    expect(card.querySelector('a')).toBeNull();
    const mvp = el.querySelector('[data-mvp]')!;
    expect(mvp.textContent).toContain('Juris Ozols');
    expect(mvp.querySelector('a')).toBeNull();
    // He joined the league since: the name leads to his page
    expect(
      withInvited('b').querySelector('[data-mvp] a')?.getAttribute('href'),
    ).toBe('/players/b');
  });
});
