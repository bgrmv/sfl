import { RatingSystemStore } from '@shared/store/rating-system.store';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { GameService, SeasonStore, WORKING_SEASON_KEY } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { TeamsService } from '@entities/team';
import { GameNoteStore } from '@features/game-note';
import { GameLease, NewGameStore } from '@features/game-edit';
import { FeatureService } from '@shared/ui/kit';
import { differenceInCalendarMonths, parse, parseISO } from 'date-fns';
import {
  gameWeek,
  saturdaysOfSeason,
  seasonLabel,
  seasonOf,
} from '@sfl/domain';
import { defaultGameDay } from '../model/wizard-steps';
import {
  firstValueFrom,
  isObservable,
  of,
  Subject,
  type Observable,
  throwError,
} from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WizardOrderEditor } from '../model/wizard-order-editor';
import { WizardState } from '../model/wizard.state';
import { toCheckOf } from '../model/confirm-queue';
import { toCheckText } from '../model/to-check';
import { WizardTodos } from '../model/wizard-todos';
import { AdminWizardPageComponent } from './admin-wizard.page';

const teams = [
  { id: 't1', name: 'BMW', color: 'YELLOW' },
  { id: 't2', name: 'HONDA', color: 'RED' },
];
/** b prefers to defend: his position is set when he is drafted. */
const players = ['a', 'b', 'c', 'd'].map((id, i) => ({
  id,
  displayName: `P-${id}`,
  number: i + 1,
  isCaptain: false,
  ...(id === 'b' ? { position: 'DEF' } : {}),
  ...(id === 'a'
    ? { user: { name: 'Ivan', nickname: 'P-a', surname: 'Petrov' } }
    : {}),
}));
/** `a` and `b` have a season: a is strong, c and d have no history. */
const season = (points: number) => ({
  bySeason: {
    '2026': {
      totalGames: 4,
      ancientRatingSystem: { totalPoints: points, lastResult: 0, plusMinus: 0 },
      positionalRatingSystem: {
        totalPoints: points,
        lastResult: 0,
        plusMinus: 0,
      },
    },
  },
});
/** The career of a captain: every game listed was captained by him. */
const career = (gamesIds: string[], gamesResults: number[], points = 30) => ({
  totalGames: gamesIds.length,
  gamesIds,
  gamesResults,
  captainedGamesIds: gamesIds,
  gamesMaxWinStreak: 2,
  ancientRatingSystem: { totalPoints: points, lastResult: 0, plusMinus: 0 },
  positionalRatingSystem: { totalPoints: points, lastResult: 0, plusMinus: 0 },
});
/** a and c met as captains in g1 (a won) and g2 (a draw). */
const withHistory = players.map(p =>
  p.id === 'a'
    ? {
        ...p,
        metadata: {
          ...season(40),
          byCareer: career(['g1', 'g2', 'g3'], [1, 0, 1], 40),
        },
      }
    : p.id === 'c'
      ? {
          ...p,
          metadata: {
            ...season(4),
            byCareer: career(['g1', 'g2', 'g5'], [-1, 0, 1], 4),
          },
        }
      : p,
);
const lineup = [
  ['a', 't1', true],
  ['b', 't1', false],
  ['c', 't2', true],
  ['d', 't2', false],
].map(([playerId, teamId, isCaptain]) => ({
  playerId,
  teamId,
  isCaptain,
  isMVP: false,
  isDual: false,
  position: 'GK',
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByOwn: 0,
  assists: 0,
}));
const saved = { id: 'g1', number: 3, season: 2026, playedAt: '2026-11-21' };

const stored = {
  ...saved,
  status: 'draft',
  teams,
  statistics: lineup,
  halfTimeAfter: 0,
};
/** A saved game with every step done (a is the MVP): all its steps open. */
const complete = {
  ...stored,
  statistics: lineup.map(l => (l.playerId === 'a' ? { ...l, isMVP: true } : l)),
};

function setup(
  leaseState: 'none' | 'held' | 'busy' = 'none',
  params: Record<string, string> = {},
  history: unknown[] = [stored],
  query: Record<string, string> = {},
  roles = ['ADMIN'],
) {
  const games = {
    create: vi.fn<(game: unknown) => unknown>(() => of(saved)),
    update: vi.fn<(...args: unknown[]) => unknown>(() => of(stored)),
    updateAdditions: vi.fn<(...args: unknown[]) => unknown>(() => of(stored)),
    find: vi.fn(() => of(history)),
    storyAuthors: vi.fn(() =>
      of([
        { id: 'u-ivo', name: 'Ivo P. (Ivo11)' },
        { id: 'u-ola', name: 'Ola B.' },
      ]),
    ),
    fanOptions: vi.fn(() =>
      of([
        {
          userId: 'u-a',
          label: 'P-a',
          playerId: 'a',
          kind: 'player',
          recent: true,
        },
        {
          userId: 'u-zoe',
          label: 'Zoe Kalna',
          playerId: null,
          kind: 'user',
          recent: false,
        },
        {
          userId: 'u-anna',
          label: 'Anna Ozola',
          playerId: null,
          kind: 'fan',
          recent: true,
        },
      ]),
    ),
    createFan: vi.fn((fan: { name: string; surname: string }) =>
      of({
        userId: 'u-new',
        label: `${fan.name} ${fan.surname}`,
        playerId: null,
        kind: 'fan',
        recent: false,
      }),
    ),
    addTodo: vi.fn((_id: string, body: { text: string; place?: string }) =>
      of({
        ...stored,
        todos: [
          {
            id: 'x1',
            text: body.text,
            place: body.place ?? '',
            createdBy: 'me',
            createdByName: 'Me',
            createdAt: '2026-12-18T10:00:00.000Z',
            doneAt: null,
          },
        ],
      }),
    ),
    replyTodo: vi.fn(() => of({ ...stored, todos: [] })),
    patchTodo: vi.fn(() => of({ ...stored, todos: [] })),
    history: vi.fn<(id: string) => unknown>(() =>
      of({ versions: [], votedFor: null, since: null }),
    ),
    confirm: vi.fn((id: string) =>
      of({
        ...complete,
        id,
        status: 'review',
        createdBy: 'me',
        confirmations: [{ accountId: 'me', name: 'Me', at: 'x' }],
      }),
    ),
  };
  const statsPlayers = signal<unknown[]>(withHistory);
  const loadStats = vi.fn(() =>
    statsPlayers.update(list => [...list, { id: 'n', newcomer: true }]),
  );
  const playersApi = { find: vi.fn<() => unknown>(() => of(players)) };
  const lease = {
    state: signal(leaseState),
    owner: signal<string | null>('Anna'),
    until: signal<Date | null>(null),
    closed: signal(false),
    start: vi.fn(),
  };
  /** The confirmation asked: the test answers it with `answer.next(...)`. */
  const answer = new Subject<boolean | undefined>();
  const dialogRef = { afterClosed: () => answer, close: vi.fn() };
  const dialog = {
    open: vi.fn<(...args: unknown[]) => typeof dialogRef>(() => dialogRef),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: MatDialog, useValue: dialog },
      { provide: AuthService, useValue: authStub(roles) },
      { provide: TeamsService, useValue: { find: () => of(teams) } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap(params)),
          queryParamMap: of(convertToParamMap(query)),
        },
      },
    ],
  });
  TestBed.overrideComponent(AdminWizardPageComponent, {
    set: {
      providers: [
        NewGameStore,
        { provide: GameService, useValue: games },
        {
          provide: PlayersService,
          useValue: {
            find: playersApi.find,
            tournamentEntrants: (season: number) =>
              of({ season, playerIds: [] }),
          },
        },
        {
          provide: PlayersStatsStore,
          useValue: { playersEntities: statsPlayers, load: loadStats },
        },
        { provide: GameLease, useValue: lease },
        WizardState,
        WizardOrderEditor,
        WizardTodos,
      ],
    },
  });
  const router = TestBed.inject(Router);
  Object.defineProperty(router, 'url', { get: () => '/admin/wizard' });
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(AdminWizardPageComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const store = fixture.debugElement.injector.get(NewGameStore);
  const click = (label: string) => {
    const b = [...el.querySelectorAll('button')].find(
      x =>
        x.textContent?.includes(label) ||
        x.getAttribute('aria-label') === label,
    ) as HTMLButtonElement;
    b.click();
    fixture.detectChanges();
  };
  /** The field of an `sfl-select` by its label. */
  const field = (label: string) =>
    el.querySelector<HTMLInputElement>(
      `input[role="combobox"][aria-label="${label}"]`,
    );
  /** Opens an `sfl-select` and gives its options back. */
  const optionsOf = (label: string) => {
    field(label)!.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    return [
      ...field(label)!
        .closest('sfl-select')!
        .querySelectorAll<HTMLElement>('[role="option"]'),
    ];
  };
  /** Opens an `sfl-select` and presses the option with all these words. */
  const choose = (label: string, ...words: string[]) => {
    optionsOf(label)
      .find(o => words.every(t => o.textContent?.includes(t)))!
      .click();
    fixture.detectChanges();
  };
  const pick = (id: string, value: string) => {
    if (id.startsWith('wz-cap-')) {
      // The card of a team is called by its colour (owner 2026-12-19)
      const colour = id === 'wz-cap-t1' ? 'Yellow' : 'Red';
      choose(`Captain · ${colour}`, `P-${value}`);
      return;
    }
    const select = el.querySelector(`#${id}`) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const type = (id: string, value: string) => {
    const input = el.querySelector(`#${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  /** Presses a Saturday in the calendar: the month is moved with the arrows first. */
  const saturday = (iso: string) => {
    const wanted = parseISO(iso);
    const shown = parse(
      el.querySelector('.title')!.textContent!.trim(),
      'LLLL yyyy',
      new Date(),
    );
    const delta = differenceInCalendarMonths(wanted, shown);
    const arrow = delta > 0 ? 'Next month' : 'Previous month';
    for (let i = 0; i < Math.abs(delta); i++) {
      (
        el.querySelector(`button[aria-label="${arrow}"]`) as HTMLButtonElement
      ).click();
      fixture.detectChanges();
    }
    const day = [...el.querySelectorAll<HTMLButtonElement>('.day.sat')].find(
      b => b.firstChild?.textContent?.trim() === String(wanted.getDate()),
    )!;
    day.click();
    fixture.detectChanges();
  };
  return {
    fixture,
    el,
    store,
    state: fixture.debugElement.injector.get(WizardState),
    games,
    lease,
    navigate,
    dialog,
    dialogRef,
    playersApi,
    answer,
    click,
    field,
    optionsOf,
    choose,
    pick,
    type,
    saturday,
  };
}

/** Both teams drafted: a, b in BMW (a captain), c, d in HONDA (c captain). */
/** The captains of both teams, on the captains step. */
function captains(w: ReturnType<typeof setup>) {
  w.click('2 · Captains');
  w.pick('wz-cap-t1', 'a');
  w.pick('wz-cap-t2', 'c');
}

/** The steps go in order: the captains first, then the draft opens. */
function draft(w: ReturnType<typeof setup>) {
  captains(w);
  w.click('3 · Draft');
  for (const [p, t] of [
    ['b', 'Team P-a'],
    ['d', 'Team P-c'],
  ]) {
    w.click(`Add P-${p} to ${t}`);
  }
}

/** The statistics done (a position for everybody, an MVP): the order and the review open. */
/** The tick of MVP lives before S26/27: a new game of today is in the season of the medals (S10.101). */
function beforeMedals(w: ReturnType<typeof setup>) {
  w.store.updateGameFields({ season: 2026 });
  w.fixture.detectChanges();
}

function fill(w: ReturnType<typeof setup>, mvp = true) {
  draft(w);
  for (const r of w.store.statisticsEntities())
    if (!r.position) w.store.changePosition(r, 'MID' as never);
  if (mvp && !w.store.statisticsEntities().some(r => r.isMVP))
    w.store.toggleIsMVP(w.store.statisticsEntities()[0]);
  w.fixture.detectChanges();
}

describe('AdminWizardPageComponent (S10.67)', () => {
  beforeEach(() => {
    localStorage.removeItem('sfl.wizard.season');
    // The default Saturday of a new game comes from today; the mocked history has game 3
    // of every season, so a today on the third Saturday of a season would find it taken
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('shows eight steps and moves between them', () => {
    const w = setup();

    expect(w.el.querySelectorAll('ol[aria-label="Steps"] li').length).toBe(8);
    w.click('Next:');
    expect(w.el.textContent).toContain('Captain');
    expect(w.el.querySelector('[aria-current="step"]')?.textContent).toContain(
      '2 · Captains',
    );
  });

  it('a captain chosen from all players gets a row and the badge; the draft adds the rest', () => {
    const w = setup();
    draft(w);

    const rows = w.store.statisticsEntities();
    expect(rows.map(r => `${r.teamId}:${r.playerId}`).sort()).toEqual([
      't1:a',
      't1:b',
      't2:c',
      't2:d',
    ]);
    expect(
      rows
        .filter(r => r.isCaptain)
        .map(r => r.playerId)
        .sort(),
    ).toEqual(['a', 'c']);
  });

  it('a captain replaced or cleared leaves the team, unless a goal of the order names him', () => {
    const w = setup();
    w.click('2 · Captains');
    const squad = () =>
      w.store
        .statisticsEntities()
        .map(r => `${r.teamId}:${r.playerId}${r.isCaptain ? '*' : ''}`)
        .sort();

    w.pick('wz-cap-t1', 'a');
    w.pick('wz-cap-t1', 'b');
    expect(squad()).toEqual(['t1:b*']);

    (
      w.el.querySelector(
        'button[aria-label="Clear Captain · Yellow"]',
      ) as HTMLButtonElement
    ).click();
    w.fixture.detectChanges();
    expect(squad()).toEqual([]);

    // A former captain with a goal in the order stays: the goal needs its scorer
    w.pick('wz-cap-t1', 'a');
    w.store.setEvents([
      { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
    ]);
    w.pick('wz-cap-t1', 'b');
    expect(squad()).toEqual(['t1:a', 't1:b*']);
  });

  describe('the captains tournament suggests pairs (S10.136)', () => {
    /** Games 1 and 2 of S26/27: a led the first draft against b, c against d. */
    const played = [
      ['p1', 1, 'a', 'b', '2026-12-05'],
      ['p2', 2, 'c', 'd', '2026-12-12'],
    ].map(([id, number, first, second, day]) => ({
      id,
      number,
      season: 2027,
      playedAt: new Date(`${day}T12:00:00.000Z`),
      status: 'published',
      teams,
      statistics: [
        { ...lineup[0], playerId: first, isCaptain: true },
        { ...lineup[2], playerId: second, isCaptain: true },
      ],
      metadata: {
        captainFirstDraft: first,
        captainSecondDraft: second,
        scoreFirstDraft: 2,
        scoreSecondDraft: 1,
      },
    }));

    it('up to 5 pairs without a repeated draft; a pair chosen puts both captains', () => {
      const w = setup('none', {}, played);
      w.click('2 · Captains');
      const pairs = [
        ...w.el.querySelectorAll<HTMLButtonElement>('button[data-pair]'),
      ];
      expect(pairs.length).toBeGreaterThan(0);
      expect(pairs.length).toBeLessThanOrEqual(5);
      // a and c were first last time, b and d second: the first suggestion swaps them
      const [first, second] = pairs[0].dataset['pair']!.split(':');
      expect(['b', 'd']).toContain(first);
      expect(['a', 'c']).toContain(second);
      expect(pairs[0].textContent).toContain('Not met yet');
      pairs[0].click();
      w.fixture.detectChanges();
      const captainOf = (team: string) =>
        w.store.statisticsEntities().find(r => r.teamId === team && r.isCaptain)
          ?.playerId;
      expect([captainOf('t1'), captainOf('t2')]).toEqual([first, second]);
      // the same pair again changes nothing, the swapped one swaps the captains
      w.state.pickPair(first, second);
      w.state.pickPair(second, first);
      w.fixture.detectChanges();
      expect([captainOf('t1'), captainOf('t2')]).toEqual([second, first]);
      expect(w.store.statisticsEntities()).toHaveLength(2);
    });

    it('a captain who did not come is left out of the suggestions', () => {
      const w = setup('none', {}, played);
      w.click('2 · Captains');
      (
        w.el.querySelector('button[data-absent="b"]') as HTMLButtonElement
      ).click();
      w.fixture.detectChanges();
      expect(
        w.el
          .querySelector('button[data-absent="b"]')
          ?.getAttribute('aria-pressed'),
      ).toBe('true');
      const pairs = [
        ...w.el.querySelectorAll<HTMLButtonElement>('button[data-pair]'),
      ].map(b => b.dataset['pair']!);
      expect(pairs.length).toBeGreaterThan(0);
      expect(pairs.some(p => p.split(':').includes('b'))).toBe(false);
    });
  });

  describe('the goal order places the totals (board Order, S10.27)', () => {
    /** a heads one goal with an assist of b, c scores one for HONDA, d puts one into his own net. */
    const totals = (w: ReturnType<typeof setup>) => {
      fill(w, false);
      beforeMedals(w);
      w.click('4 · Statistics');
      w.click('Add one header for P-a');
      w.click('Add one assist for P-b');
      w.click('Add one goal for P-c');
      w.click('Add one own goal for P-d');
      (
        w.el.querySelector('input[aria-label="MVP P-a"]') as HTMLInputElement
      ).click();
      w.fixture.detectChanges();
      w.click('5 · Goal order');
    };
    const order = (w: ReturnType<typeof setup>) => w.store.game().events ?? [];
    /** Three more players of the first team. */
    const teammates = (w: ReturnType<typeof setup>) => {
      for (const id of ['e', 'f', 'g']) {
        w.store.addPlayer({
          id,
          displayName: `P-${id}`,
          number: 9,
        } as never);
        w.state.addToTeam(id, 't1');
      }
      w.fixture.detectChanges();
    };
    /** The names chosen in an `sfl-select` with several values. */
    const chosen = (w: ReturnType<typeof setup>, label: string) =>
      [
        ...w.el.querySelectorAll(`ul[aria-label="Chosen, ${label}"] button`),
      ].map(b => b.textContent!.replace('×', '').trim());
    /** The answers of the two questions about the open goal. */
    const picked = (w: ReturnType<typeof setup>) =>
      [
        ...w.el.querySelectorAll(
          '.wz-editor [role="radio"][aria-checked="true"]',
        ),
      ].map(b => b.textContent!.trim());
    const pool = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('[aria-labelledby="wz-pool-h"]')!.textContent;
    const check = (w: ReturnType<typeof setup>, key: string) =>
      w.el.querySelector(`[data-check="${key}"]`) as HTMLElement;

    it('lists the goals to place from the totals; a placed goal opens for its assists', () => {
      const w = setup();
      totals(w);
      expect(pool(w)).toContain('Goals to place · 3');

      w.click('Place P-a · header');
      expect(order(w)).toEqual([
        { n: 1, kind: 'head', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      expect(pool(w)).toContain('Goals to place · 2');
      // The goal is open: the team and the scorer come from the totals
      expect(w.el.querySelector('[data-goal-team]')?.textContent).toContain(
        'Team P-a',
      );
      expect(w.field('Who scored?')!.value).toBe('P-a');
      expect(w.el.querySelector('.wz-preview')?.textContent).toContain(
        'P-a (Team P-a) · header ×2',
      );
      w.choose('Who passed?', 'P-b');
      w.click('Done with goal 1');

      expect(order(w)[0].assistIds).toEqual(['b']);
      // The totals are not changed by the order
      const a = w.store.statisticsEntities().find(r => r.playerId === 'a')!;
      expect(a.goalsByHead).toBe(1);
      // A header moves the score by 2
      expect(
        w.el.querySelector('[aria-label="Score changes from 0 : 0 to 2 : 0"]'),
      ).not.toBeNull();
    });

    it('who has no free assist is not in the list; a chosen one stays (S10.213)', () => {
      const w = setup();
      fill(w, false);
      teammates(w);
      beforeMedals(w);
      w.click('4 · Statistics');
      w.click('Add one header for P-a');
      w.click('Add one assist for P-b');
      w.click('5 · Goal order');
      w.click('Place P-a · header');

      const names = () =>
        w
          .optionsOf('Who passed?')
          .map(o => o.querySelector('.label')!.textContent!.trim());
      expect(names()).toEqual(['P-b']);
      expect(w.optionsOf('Who passed?')[0].textContent).toContain('1 free');
      w.choose('Who passed?', 'P-b');
      expect(names()).toEqual(['P-b']);
      expect(chosen(w, 'Who passed?')).toEqual(['P-b']);
    });

    it('nobody has a free assist: the list and the hint say why (S10.213)', () => {
      const w = setup();
      fill(w, false);
      beforeMedals(w);
      w.click('4 · Statistics');
      w.click('Add one goal for P-a');
      w.click('5 · Goal order');
      w.click('Place P-a · goal');

      expect(w.optionsOf('Who passed?')).toHaveLength(0);
      const why = 'Nobody in the team has a free assist left';
      const choice = w.field('Who passed?')!.closest('.wz-choice')!;
      expect(choice.querySelector('.empty')!.textContent).toContain(why);
      expect(choice.querySelector('.k-hint')!.textContent).toContain(why);
    });

    it('the scorer and the assister of the goal stay when the totals no longer have them (S10.213)', () => {
      const w = setup();
      totals(w);
      w.click('Place P-a · header');
      w.choose('Who passed?', 'P-b');
      const row = (id: string) =>
        w.store.statisticsEntities().find(r => r.playerId === id)!;
      w.state.stepStat(row('a'), 'goalsByHead', -1);
      w.state.stepStat(row('b'), 'assists', -1);
      w.fixture.detectChanges();

      expect(w.field('Who scored?')!.value).toBe('P-a');
      expect(chosen(w, 'Who passed?')).toEqual(['P-b']);
      expect(w.optionsOf('Who scored?').map(o => o.textContent)).toContainEqual(
        expect.stringContaining('not in the totals'),
      );
    });

    describe('every choice is kept at once (S10.213)', () => {
      const sign = (w: ReturnType<typeof setup>) =>
        w.el.querySelector('[data-goal-saved]')!.textContent!.trim();
      const buttons = (w: ReturnType<typeof setup>) =>
        [...w.el.querySelectorAll('.wz-editor .wz-saved button')].map(b =>
          b.textContent!.trim(),
        );

      it('no button to save; Undo is there only after a change', () => {
        const w = setup();
        totals(w);
        w.click('Place P-a · header');
        expect(w.el.textContent).not.toContain('Save goal');
        expect(buttons(w)).toEqual([]);

        w.choose('Who passed?', 'P-b');
        expect(order(w)[0].assistIds).toEqual(['b']);
        expect(buttons(w)).toEqual(['Undo']);

        w.click('Undo the changes of goal 1');
        expect(order(w)[0].assistIds).toEqual([]);
        expect(buttons(w)).toEqual([]);
      });

      it('a goal without a scorer does not replace the good one', () => {
        const w = setup();
        totals(w);
        w.click('Place P-a · header');
        w.choose('Who passed?', 'P-b');
        const good = order(w);

        w.click('Clear Who scored?');
        expect(order(w)).toEqual(good);
        expect(sign(w)).toContain('Not saved');
        expect(
          w.field('Who scored?')!.closest('sfl-select')!.textContent,
        ).toContain('the goal stays as it was');

        // The same scorer again: his assists were not lost on the way
        w.choose('Who scored?', 'P-a');
        expect(order(w)).toEqual(good);
        w.click('Clear Who scored?');
        w.click('Done with goal 1');
        expect(order(w)).toEqual(good);
      });

      it('the open list stays open while assists are chosen one by one', () => {
        const w = setup();
        fill(w);
        teammates(w);
        w.click('5 · Goal order');
        w.click('Live scorer');
        w.click('Add a goal');
        w.choose('Who scored?', 'P-a');
        const field = w.field('Who passed?')!;
        w.choose('Who passed?', 'P-b');
        w.choose('Who passed?', 'P-e');
        expect(w.field('Who passed?')).toBe(field);
        expect(field.getAttribute('aria-expanded')).toBe('true');
        expect(order(w)[0].assistIds).toEqual(['b', 'e']);
      });

      it('live: a new goal without a scorer is not in the order; Cancel drops it, the totals stay', () => {
        const w = setup();
        fill(w);
        w.click('5 · Goal order');
        w.click('Live scorer');
        w.click('Add a goal');
        expect(order(w)).toEqual([]);
        w.click('Cancel');
        expect(w.field('Who scored?')).toBeNull();
        expect(order(w)).toEqual([]);

        // The next goal can be added while the last one is open
        w.click('Add a goal');
        w.choose('Who scored?', 'P-a');
        w.click('Add a goal');
        w.choose('Who scored?', 'P-c');
        expect(order(w).map(e => e.authorId)).toEqual(['a', 'c']);
        const goals = (id: string) =>
          w.store.statisticsEntities().find(r => r.playerId === id)!
            .goalsByFoot;
        expect([goals('a'), goals('c')]).toEqual([1, 1]);
      });

      it('live: Undo takes the totals back too', () => {
        const w = setup();
        fill(w);
        w.click('5 · Goal order');
        w.click('Live scorer');
        w.click('Add a goal');
        w.choose('Who scored?', 'P-a');
        w.choose('Who passed?', 'P-b');
        const assists = () =>
          w.store.statisticsEntities().find(r => r.playerId === 'b')!.assists;
        expect(assists()).toBe(1);
        w.click('Undo the changes of goal 1');
        expect(assists()).toBe(0);
      });
    });

    describe('the order of a saved game (S10.213)', () => {
      const withGoals = {
        ...stored,
        status: 'draft',
        statistics: lineup.map(l => ({
          ...l,
          goalsByFoot: l.playerId === 'a' ? 2 : 0,
          assists: l.playerId === 'b' ? 1 : 0,
        })),
        events: [
          { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: ['b'] },
          { n: 2, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
        ],
      };
      const open = () => {
        const w = setup('held', { season: '2026', number: '3' }, [withGoals]);
        w.click('5 · Goal order');
        w.games.update.mockClear();
        w.games.update.mockImplementation((_id, dto) =>
          of({ ...withGoals, events: (dto as { events?: unknown }).events }),
        );
        return w;
      };
      const saveState = (w: ReturnType<typeof setup>) =>
        (w.el.querySelector('button[data-save]') as HTMLElement).dataset[
          'save'
        ];

      it('an assist moved to another goal is saved by itself; the half-way order is not', () => {
        vi.useFakeTimers();
        try {
          const w = open();
          vi.advanceTimersByTime(5000);
          w.games.update.mockClear();
          w.fixture.detectChanges();
          expect(saveState(w)).toBe('saved');

          w.click('Edit goal 1');
          w.choose('Who passed?', 'P-b');
          vi.advanceTimersByTime(5000);
          w.fixture.detectChanges();
          expect(w.games.update).not.toHaveBeenCalled();
          expect(saveState(w)).toBe('invalid');
          expect(
            w.el.querySelector('[data-goal-saved]')!.textContent,
          ).toContain('Saved once every goal and assist is placed');

          w.click('Edit goal 2');
          w.choose('Who passed?', 'P-b');
          expect(saveState(w)).toBe('pending');
          vi.advanceTimersByTime(4100);
          w.fixture.detectChanges();
          expect(w.games.update).toHaveBeenCalledTimes(1);
          expect(w.games.update.mock.calls[0][1]).toMatchObject({
            events: [{ assistIds: [] }, { assistIds: ['b'] }],
          });
          expect(saveState(w)).toBe('saved');
          expect(
            w.el.querySelector('[data-goal-saved]')!.textContent!.trim(),
          ).toBe('Saved');
        } finally {
          vi.useRealTimers();
        }
      });

      it('a leave with a half-way order asks first', () => {
        const w = open();
        expect(w.state.canLeave()).toBe(true);
        w.click('Edit goal 1');
        w.choose('Who passed?', 'P-b');
        expect(isObservable(w.state.canLeave())).toBe(true);
      });
    });

    it('three assists are the most: the fourth teammate is grey with the reason, a press takes one back (S10.85)', () => {
      const w = setup();
      fill(w);
      teammates(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      for (const nick of ['P-b', 'P-e', 'P-f']) w.choose('Who passed?', nick);
      expect(chosen(w, 'Who passed?')).toEqual(['P-b', 'P-e', 'P-f']);
      const last = () =>
        w.optionsOf('Who passed?').find(o => o.textContent?.includes('P-g'))!;
      expect(last().getAttribute('aria-disabled')).toBe('true');
      expect(last().textContent).toContain('3 is the most');

      w.choose('Who passed?', 'P-e');
      expect(chosen(w, 'Who passed?')).toEqual(['P-b', 'P-f']);
      expect(last().getAttribute('aria-disabled')).toBeNull();
      w.click('Done with goal 1');
      expect(order(w)[0].assistIds).toEqual(['b', 'f']);
    });

    it('the scorers stand under their teams, the own goals apart (S10.85)', () => {
      const w = setup();
      totals(w);
      w.click('Place P-a · header');
      const rows = w.optionsOf('Who scored?');
      expect(
        rows.map(o => [
          o.parentElement!.querySelector('.group')!.textContent!.trim(),
          o.querySelector('.label')!.textContent!.trim(),
          o.querySelector('.meta')!.textContent!.trim(),
        ]),
      ).toEqual([
        ['Team P-a', 'P-a', 'header · 1 left'],
        ['Team P-c', 'P-c', 'goal · 1 left'],
        ['Own goal for Team P-a', 'P-d', 'own goal · 1 left'],
      ]);
    });

    it('a scorer of the other team drops the assists of the first one (S10.85)', () => {
      const w = setup();
      fill(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      w.choose('Who passed?', 'P-b');
      w.choose('Who scored?', 'P-c');
      expect(chosen(w, 'Who passed?')).toEqual([]);
      w.click('Done with goal 1');
      expect(order(w)[0]).toMatchObject({
        teamId: 't2',
        authorId: 'c',
        assistIds: [],
      });
    });

    it('a transfer scores for the team he is chosen in (S10.85)', () => {
      const w = setup();
      fill(w);
      w.click('3 · Draft');
      w.click('Add P-b to Team P-c too');
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      const rows = w
        .optionsOf('Who scored?')
        .filter(
          o =>
            o.textContent?.includes('P-b') &&
            !o.textContent.includes('own goal'),
        );
      expect(rows).toHaveLength(2);
      rows
        .find(o =>
          o
            .parentElement!.querySelector('.group')!
            .textContent!.includes('Team P-c'),
        )!
        .click();
      w.fixture.detectChanges();
      expect(w.el.querySelector('[data-goal-team]')?.textContent).toContain(
        'Team P-c',
      );
      w.click('Done with goal 1');
      expect(order(w)[0]).toMatchObject({ teamId: 't2', authorId: 'b' });
    });

    it('the way and the attack always have an answer; the scorer can be cleared (S10.85)', () => {
      const w = setup();
      fill(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      expect(picked(w)).toEqual(['Straight', 'Foot']);
      expect(w.el.querySelector('[aria-label="Clear Who scored?"]')).not.toBe(
        null,
      );
      // The scorer cleared: nothing to save, the team is not known
      w.click('Clear Who scored?');
      expect(order(w)).toMatchObject([{ authorId: 'a' }]);
      expect(w.el.querySelector('[data-goal-team]')?.textContent).toContain(
        'Known from the scorer',
      );
    });

    it('an own goal counts for the rivals of its author and asks for the last touch (S10.222)', () => {
      const w = setup();
      totals(w);
      w.click('Place P-d · own goal');
      expect(order(w)[0]).toMatchObject({
        kind: 'own',
        teamId: 't1',
        authorId: 'd',
      });
      expect(order(w)[0].attack).toBe('foot');
      expect(picked(w)).toEqual(['Own goal', 'Foot']);
      w.choose('Last touch', 'P-b');
      expect(order(w)[0].attackerId).toBe('b');
      // His only assist is given: nobody else is left to have passed
      w.click('Done with goal 1');
      expect(
        w.el.querySelector('[aria-labelledby="wz-assists-h"]')?.textContent,
      ).toContain('Assists · 1 of 1 used');
    });

    describe('how the ball went in and how the attack ended (S10.222)', () => {
      const stat = (w: ReturnType<typeof setup>, id: string) =>
        w.store.statisticsEntities().find(r => r.playerId === id)!;

      it('from totals: a header made an own goal changes the totals, Undo gives them back', () => {
        const w = setup();
        totals(w);
        w.click('Place P-a · header');
        w.choose('Who passed?', 'P-b');
        w.click('Done with goal 1');
        w.click('Edit goal 1');

        w.click('Own goal');
        // Nobody is named yet: the order keeps the header
        expect(order(w)[0]).toMatchObject({ kind: 'head', authorId: 'a' });
        expect(w.field('Last touch')!.value).toBe('P-a');
        expect(w.optionsOf('Who scored?')).toHaveLength(2);
        w.choose('Who scored?', 'P-c', 'new in totals');

        expect(order(w)[0]).toEqual({
          n: 1,
          kind: 'own',
          teamId: 't1',
          authorId: 'c',
          assistIds: ['b'],
          attack: 'head',
          attackerId: 'a',
        });
        expect(stat(w, 'a')).toMatchObject({ goalsByHead: 0, assists: 1 });
        expect(stat(w, 'b').assists).toBe(1);
        expect(stat(w, 'c').goalsByOwn).toBe(1);
        // After a header it weighs 2
        expect(w.state.scoreText(0, true)).toBe('2 : 0');
        expect(w.state.summary().score[0]).toBe(3);

        w.click('Undo the changes of goal 1');
        expect(order(w)[0]).toEqual({
          n: 1,
          kind: 'head',
          teamId: 't1',
          authorId: 'a',
          assistIds: ['b'],
        });
        expect(stat(w, 'a')).toMatchObject({ goalsByHead: 1, assists: 0 });
        expect(stat(w, 'b').assists).toBe(1);
        expect(stat(w, 'c').goalsByOwn).toBe(0);
      });

      it('from totals: an own goal that waits for its place is taken, the old goal goes back', () => {
        const w = setup();
        totals(w);
        w.click('Place P-a · header');
        w.click('Own goal');
        w.choose('Who scored?', 'P-d', '1 left');

        // The totals say a has no assist: he is not the last touch
        expect(order(w)[0]).toEqual({
          n: 1,
          kind: 'own',
          teamId: 't1',
          authorId: 'd',
          assistIds: [],
          attack: 'head',
        });
        expect(stat(w, 'a')).toMatchObject({ goalsByHead: 1, assists: 0 });
        expect(stat(w, 'd').goalsByOwn).toBe(1);
        expect(pool(w)).toContain('P-a');
      });

      it('live: a penalty names who was fouled, the scorer himself gets no assist', () => {
        const w = setup();
        fill(w);
        w.click('5 · Goal order');
        w.click('Live scorer');
        w.click('Add a goal');
        w.click('Penalty');
        w.choose('Who scored?', 'P-a');
        w.click('Header');
        expect(stat(w, 'a')).toMatchObject({ goalsByPenalty: 1, assists: 0 });

        w.choose('Who was fouled?', 'P-b');
        expect(stat(w, 'b').assists).toBe(1);
        w.choose('Who was fouled?', 'P-a', 'took it himself');
        expect(stat(w, 'a').assists).toBe(0);
        expect(stat(w, 'b').assists).toBe(0);
        expect(order(w)[0]).toMatchObject({
          kind: 'penalty',
          attack: 'head',
          attackerId: 'a',
        });

        w.click('Straight');
        expect(order(w)[0]).toEqual({
          n: 1,
          kind: 'head',
          teamId: 't1',
          authorId: 'a',
          assistIds: [],
        });
        expect(stat(w, 'a')).toMatchObject({
          goalsByPenalty: 0,
          goalsByHead: 1,
        });
      });

      it('an own goal saved without the attack opens as it was; an answer gives its people assists', () => {
        const w = setup();
        totals(w);
        w.store.setEvents([
          { n: 1, kind: 'own', teamId: 't1', authorId: 'd', assistIds: ['b'] },
        ]);
        w.fixture.detectChanges();
        w.click('Edit goal 1');
        expect(picked(w)).toEqual(['Own goal']);
        expect(w.field('Players involved')).not.toBeNull();
        expect(w.field('Last touch')).toBeNull();
        expect(order(w)[0].attack).toBeUndefined();
        expect(w.state.scoreText(0, true)).toBe('1 : 0');

        w.click('Header');
        expect(stat(w, 'b').assists).toBe(2);
        expect(w.state.scoreText(0, true)).toBe('2 : 0');
      });
    });

    it('checks every goal and assist; the order is complete when all are placed', () => {
      const w = setup();
      totals(w);
      expect(check(w, 'goal').textContent).toContain('0 of 1 goal');

      w.click('Place P-c · goal');
      w.click('Done with goal 1');
      w.click('Place P-a · header');
      w.choose('Who passed?', 'P-b');
      w.click('Done with goal 2');
      expect(check(w, 'assist').classList).toContain('ok');
      expect(check(w, 'own').classList).toContain('todo');
      w.click('Place P-d · own goal');
      w.click('Done with goal 3');

      expect(pool(w)).toContain('Goals to place · 0');
      expect(check(w, 'goal').classList).toContain('ok');
      expect(check(w, 'people').classList).toContain('ok');
      expect(
        w.el.querySelector('[aria-labelledby="wz-assists-h"]')?.textContent,
      ).toContain('Assists · 1 of 1 used');
    });

    it('marks the first goal at once and the winning goal when the order is complete', () => {
      const w = setup();
      totals(w);
      const marks = () =>
        [...w.el.querySelectorAll('.wz-goal')].map(
          li => li.querySelector('.wz-moment')?.textContent?.trim() ?? '',
        );

      w.click('Place P-c · goal');
      w.click('Done with goal 1');
      w.click('Place P-a · header');
      w.choose('Who passed?', 'P-b');
      w.click('Done with goal 2');
      expect(marks()).toEqual(['First goal', '']);

      // 0:1, the header makes it 2:1, the own goal 3:1: the header took the winner past 1
      w.click('Place P-d · own goal');
      w.click('Done with goal 3');
      expect(marks()).toEqual(['First goal', 'Winning goal', '']);
    });

    it('one goal can be both the first and the winning one: it has both marks (S10.97)', () => {
      const w = setup();
      fill(w, false);
      w.click('4 · Statistics');
      w.click('Add one goal for P-a');
      w.click('5 · Goal order');
      w.click('Place P-a · goal');
      w.click('Done with goal 1');

      expect(
        [...w.el.querySelectorAll('.wz-goal .wz-moment')].map(m =>
          m.textContent?.trim(),
        ),
      ).toEqual(['First goal', 'Winning goal']);
    });

    it('moves, reopens and returns goals; the numbers follow', () => {
      const w = setup();
      totals(w);
      w.click('Place P-a · header');
      w.click('Done with goal 1');
      w.click('Place P-c · goal');
      w.click('Done with goal 2');

      w.click('Move goal 2 up');
      expect(order(w).map(e => e.authorId)).toEqual(['c', 'a']);
      expect(order(w).map(e => e.n)).toEqual([1, 2]);

      w.click('Edit goal 2');
      expect(
        w.el
          .querySelector('[aria-label="Done with goal 2"]')
          ?.getAttribute('aria-expanded'),
      ).toBe('true');
      w.choose('Who passed?', 'P-b');
      expect(order(w)[1].assistIds).toEqual(['b']);
      w.click('Undo the changes of goal 2');
      expect(order(w)[1].assistIds).toEqual([]);

      w.click('Return goal 1 to the list');
      expect(order(w)).toEqual([
        { n: 1, kind: 'head', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      expect(pool(w)).toContain('Goals to place · 2');
    });

    it('an order not yet complete is kept but not saved; the review says so', () => {
      const w = setup();
      totals(w);
      w.click('Place P-c · goal');
      w.click('Done with goal 1');
      w.click('8 · Review');
      expect(
        w.el.querySelector('[data-menu-panel="todos"]')!.textContent,
      ).toContain('The goal order is not complete');
      // The review step has no button of its own to save: every change is saved by itself
      expect(
        [...w.el.querySelectorAll('button')].some(b =>
          b.textContent?.includes('Save and keep editing'),
        ),
      ).toBe(false);
    });

    it('"Live scorer" adds each goal as it happens; the totals follow every change', () => {
      const w = setup();
      fill(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      const stat = (id: string) =>
        w.store.statisticsEntities().find(r => r.playerId === id)!;

      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      w.click('Header');
      w.choose('Who passed?', 'P-b');
      w.click('Done with goal 1');
      expect(order(w)).toEqual([
        { n: 1, kind: 'head', teamId: 't1', authorId: 'a', assistIds: ['b'] },
      ]);
      expect(stat('a').goalsByHead).toBe(1);
      expect(stat('b').assists).toBe(1);

      // A change of the goal moves the totals with it
      w.click('Edit goal 1');
      w.click('Foot');
      w.click('Done with goal 1');
      expect(stat('a')).toMatchObject({ goalsByHead: 0, goalsByFoot: 1 });

      w.click('Return goal 1 to the list');
      expect(order(w)).toEqual([]);
      expect(stat('a').goalsByFoot).toBe(0);
      expect(stat('b').assists).toBe(0);
    });

    it('the scorer comes first: his team is known from the draft, nobody picks it', () => {
      const w = setup();
      fill(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      expect(w.el.querySelector('input[name="wz-team"]')).toBeNull();

      w.choose('Who scored?', 'P-a');
      expect(w.el.querySelector('[data-goal-team]')?.textContent).toContain(
        'Team P-a',
      );
      // An own goal of a player of the other team counts for HONDA
      w.choose('Who scored?', 'P-d', 'own goal');
      expect(w.el.querySelector('[data-goal-team]')?.textContent).toContain(
        'Team P-a',
      );
      w.click('Done with goal 1');
      expect(order(w)[0]).toMatchObject({
        kind: 'own',
        teamId: 't1',
        authorId: 'd',
      });
    });

    it('the open goal stays while the game is made: the steps are left and visited again', () => {
      const w = setup();
      fill(w);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      w.choose('Who passed?', 'P-b');

      w.click('4 · Statistics');
      w.click('5 · Goal order');
      expect(w.field('Who scored?')!.value).toBe('P-a');
      expect(chosen(w, 'Who passed?')).toEqual(['P-b']);
      expect(order(w)).toMatchObject([{ authorId: 'a', assistIds: ['b'] }]);
    });

    it('without its flag there is no "Live scorer"; the saved goals open as "From totals" (S10.224)', () => {
      vi.spyOn(FeatureService.prototype, 'isOn').mockImplementation(
        key => key !== 'FF_ADMIN_WIZARD_LIVE_SCORER',
      );
      const w = setup();
      totals(w);
      w.click('Place P-c · goal');
      expect(w.el.textContent).not.toContain('Live scorer');
      expect(order(w)).toHaveLength(1);

      // One way is left: there is nothing to choose
      expect(w.state.orderModes()).toEqual(['From totals']);
      expect(w.el.querySelector('sfl-segmented[data-order-mode]')).toBeNull();
      vi.restoreAllMocks();
    });

    it('before S26/27 the half-time and the order are needed too, with no transfer in the game (S10.225)', () => {
      const w = setup();
      totals(w);
      beforeMedals(w);
      const rules = () => w.state.halvesProblems().map(v => v.rule);
      expect(w.el.textContent).not.toContain('Skip, order unknown');
      expect(rules()).toEqual(['P-09']);

      // The line is there at once, as in a new game, and moves
      w.click('Place P-a · header');
      expect(w.el.querySelector('[data-halftime]')).not.toBeNull();
      expect(w.store.game().halfTimeAfter).toBe(0);
      w.click('Move the half-time down');
      expect(w.store.game().halfTimeAfter).toBe(1);

      w.store.updateGameFields({ halfTimeAfter: null });
      expect(rules()).toEqual(['P-01', 'P-09']);
    });

    it('the order cannot be skipped; the half-time is a line of the list that moves (S10.114)', () => {
      const w = setup();
      totals(w);
      w.store.updateGameFields({ season: 2027 });
      w.fixture.detectChanges();
      const buttons = () =>
        [...w.el.querySelectorAll('button')].map(b => b.textContent?.trim());
      expect(buttons()).toContain('From totals');
      expect(buttons()).not.toContain('Skip, order unknown');

      // The half-time is there at once, no button adds it (S10.127)
      expect(buttons()).not.toContain('Mark the half-time');
      expect(w.store.game().halfTimeAfter).toBe(0);
      w.click('Place P-a · header');
      const line = () => w.el.querySelector('[data-halftime]') as HTMLElement;
      const button = (label: string) =>
        line().querySelector(`[aria-label="${label}"]`) as HTMLButtonElement;
      expect(line().nextElementSibling?.classList).toContain('wz-goal');
      expect(button('Move the half-time up').disabled).toBe(true);

      w.click('Move the half-time down');
      expect(w.store.game().halfTimeAfter).toBe(1);
      // After the only goal: the line closes the list
      expect(line().previousElementSibling?.classList).toContain('wz-goal');
      expect(button('Move the half-time down').disabled).toBe(true);

      // A goal moved over the half-time moves it by one goal
      w.click('Move goal 1 down');
      expect(w.store.game().halfTimeAfter).toBe(0);
      // Each line is dragged by its grip
      expect(w.el.querySelectorAll('.wz-goals .cdk-drag-handle').length).toBe(
        2,
      );
    });

    it('the injury of a row writes the half of the injury and empties a half not played (S10.112)', () => {
      const w = setup();
      fill(w);
      w.store.updateGameFields({ season: 2027 });
      w.fixture.detectChanges();
      w.click('4 · Statistics');
      const row = () =>
        w.store.statisticsEntities().find(r => r.playerId === 'a')!;
      /** The injury select: a crutch with 1 or 2, «—» for none. */
      const injury = (label: string) => {
        (
          w.el.querySelector(
            'button[aria-label^="Injury of P-a:"]',
          ) as HTMLButtonElement
        ).click();
        w.fixture.detectChanges();
        (
          w.el.querySelector(`[role="option"][title="${label}"]`) as HTMLElement
        ).click();
        w.fixture.detectChanges();
      };

      injury('Injured · 1st half');
      expect(row().injuredInHalf).toBe(1);
      expect(row().halves?.map(h => !!h)).toEqual([true, false]);

      injury('Injured · 2nd half');
      expect(row().injuredInHalf).toBe(2);
      expect(row().halves?.map(h => !!h)).toEqual([true, true]);

      injury('Not injured');
      expect(row().injuredInHalf ?? null).toBeNull();
      expect(row().halves?.map(h => !!h)).toEqual([true, true]);
    });

    it('the review shows the points of a player with the lines the domain sums (S10.112)', () => {
      const w = setup();
      totals(w);
      w.store.updateGameFields({ season: 2027 });
      w.fixture.detectChanges();
      w.click('Place P-a · header');
      w.click('Move the half-time down');
      TestBed.inject(RatingSystemStore).choose('Positional');
      w.click('8 · Review');
      const state = w.fixture.debugElement.injector.get(WizardState);
      const b = state.breakdownOf('a').positional;
      const cells = [...w.el.querySelectorAll('[data-points]')];
      const title = cells
        .map(c => c.getAttribute('title') ?? '')
        .find(t => t.includes('Goals and assists'))!;
      const halves = b.lines.filter(l => l.kind === 'half');
      expect(halves.length).toBe(2);
      for (const l of halves) {
        expect(title).toContain(`${l.half === 1 ? '1st' : '2nd'} half`);
      }
      expect(title).toContain(`Plus-minus`);
      expect(title).toContain(`Balance`);
    });

    it('from S26/27 the review sends to the goal order while it is not complete (P-09, S10.114)', () => {
      const w = setup();
      totals(w);
      w.store.updateGameFields({ season: 2027, halfTimeAfter: 0 });
      w.fixture.detectChanges();
      const state = w.fixture.debugElement.injector.get(WizardState);
      expect(state.halvesProblems().map(v => v.rule)).toContain('P-09');
      w.click('8 · Review');
      const checks = w.el.querySelector(
        '[data-menu-panel="todos"]',
      )!.textContent;
      expect(checks).toContain(
        'Required: the score of each half comes from the goal order',
      );
      // Said once: the halves do not count the missing order again (S10.157)
      expect(checks).not.toContain('Enter the order of all the goals');
    });
  });

  describe('the final score against the table (S10.85)', () => {
    const state = (w: ReturnType<typeof setup>) =>
      w.el
        .querySelector('[data-menu-panel="todos"] [data-publish-check="score"]')
        ?.getAttribute('data-state');
    const card = (w: ReturnType<typeof setup>) =>
      w.el
        .querySelector('[data-score-check]')!
        .textContent!.replace(/\s+/g, ' ');
    /** Team P-a scores a header: 2 : 0 in the table. */
    const twoNil = () => {
      const w = setup();
      fill(w);
      w.click('4 · Statistics');
      w.click('Add one header for P-a');
      return w;
    };

    it('nothing is written: nothing to check, the game waits for nothing', () => {
      const w = twoNil();
      expect(card(w)).toContain('Statistics: 2');
      expect(state(w)).toBe('pending');
      expect(w.state.requiredLeft().map(c => c.id)).not.toContain('score');
    });

    it('a different score is an error that keeps the game from the vote', () => {
      const w = twoNil();
      w.type('wz-final-0', '2');
      w.type('wz-final-1', '1');
      expect(w.store.game().finalScore).toEqual([2, 1]);
      expect(card(w)).toContain('Matches');
      expect(
        w.el.querySelector('[data-score-check] [role="alert"]')?.textContent,
      ).toContain('Differs: statistics 0, final score 1');
      expect(state(w)).toBe('error');
      expect(w.state.requiredLeft().map(c => c.id)).toContain('score');

      // The table is corrected: the error goes away
      w.click('Add one goal for P-c');
      expect(
        w.el
          .querySelector('[data-score-check] [role="alert"]')
          ?.textContent?.trim() ?? '',
      ).toBe('');
      expect(state(w)).toBe('ok');
    });

    it('an emptied field is no score; a wrong one is not taken', () => {
      const w = twoNil();
      w.type('wz-final-0', '5');
      w.type('wz-final-0', '');
      expect(w.store.game().finalScore).toBeNull();
      w.type('wz-final-0', '-3');
      expect(w.store.game().finalScore).toBeNull();
    });

    it('the score goes with the squads when they change sides', () => {
      const w = twoNil();
      w.type('wz-final-0', '2');
      w.type('wz-final-1', '0');
      w.state.swapSquads();
      w.fixture.detectChanges();
      expect(w.store.game().finalScore).toEqual([0, 2]);
      expect(state(w)).toBe('ok');
    });

    it('a change of it alone is saved when the step is left', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      w.click('4 · Statistics');
      w.type('wz-final-0', '0');
      w.type('wz-final-1', '0');
      w.click('5 · Goal order');
      expect(w.games.update).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(w.games.update.mock.calls[0])).toContain(
        '"finalScore":[0,0]',
      );
    });
  });

  it('the checks are a panel of the toolbar, not a part of the review (S10.146)', () => {
    const w = setup();
    fill(w);
    w.click('8 · Review');
    const panel = w.el.querySelector('[data-menu-panel="todos"]')!;
    const state = (id: string) =>
      panel
        .querySelector(`[data-publish-check="${id}"]`)
        ?.getAttribute('data-state');

    expect(state('positions')).toBe('ok');
    expect(
      [...panel.querySelectorAll('[data-state="error"]')].map(e =>
        e.textContent?.replace(/\s+/g, ' '),
      ),
    ).toEqual([]);
    // A new game opens on a Saturday, so the number and the season are there
    expect(state('number')).toBe('ok');
    expect(
      w.el.querySelector('sfl-wizard-review-step [data-publish-check]'),
    ).toBeNull();
    // The half-time is not marked yet: something to fill, not a problem
    expect(state('halves')).toBe('pending');
    expect(
      w.el
        .querySelector('[data-menu-button="todos"]')!
        .getAttribute('data-tone'),
    ).toBe('open');
  });

  describe('what the classic form had (S10.81)', () => {
    it('a player can move to the other team at half-time (transfer): a second row from zero, undone by its ×', () => {
      const w = setup();
      draft(w);
      w.click('4 · Statistics');
      w.click('Add one goal for P-b');
      w.click('3 · Draft');
      const rows = () =>
        w.store
          .statisticsEntities()
          .filter(r => r.playerId === 'b')
          .map(r => ({
            team: r.teamId,
            dual: r.isDual,
            goals: r.goalsByFoot,
          }));

      w.click('Add P-b to Team P-c too');
      expect(rows()).toEqual([
        { team: 't1', dual: true, goals: 1 },
        { team: 't2', dual: true, goals: 0 },
      ]);
      expect(
        w.el.querySelector('[aria-labelledby="wz-squad-t2"] .wz-picks')
          ?.textContent,
      ).toMatch(/P-b[\s\S]*transfer/);

      w.click('Remove P-b from Team P-c');
      expect(rows()).toEqual([{ team: 't1', dual: false, goals: 1 }]);
    });

    it('before S26/27 a transfer has his halves too, and the game needs the half-time and the order (S10.118)', () => {
      const w = setup();
      draft(w);
      beforeMedals(w);
      const state = w.fixture.debugElement.injector.get(WizardState);

      w.click('Add P-b to Team P-c too');
      const halves = w.store
        .statisticsEntities()
        .filter(r => r.playerId === 'b')
        .map(r => r.halves?.map(h => !!h));
      expect(halves).toEqual([
        [true, false],
        [false, true],
      ]);
      expect(state.halvesProblems().map(v => v.rule)).toContain('P-01');
    });

    const squad = (w: ReturnType<typeof setup>, team: string) =>
      w.store
        .statisticsEntities()
        .filter(r => r.teamId === team)
        .map(r => r.playerId)
        .sort();
    const captainOf = (w: ReturnType<typeof setup>, team: string) =>
      w.store.statisticsEntities().find(r => r.teamId === team && r.isCaptain)
        ?.playerId;
    const cards = (w: ReturnType<typeof setup>) =>
      [...w.el.querySelectorAll<HTMLElement>('section.wz-team')].map(s => ({
        id: s.getAttribute('aria-labelledby'),
        colour: s.style.getPropertyValue('--team'),
      }));

    it('"Swap squads" on the draft: the players change sides, the goals of the order follow', () => {
      const w = setup();
      draft(w);
      w.store.setEvents([
        { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      w.click('3 · Draft');
      w.click('Swap squads');

      expect(squad(w, 't1')).toEqual(['c', 'd']);
      expect(squad(w, 't2')).toEqual(['a', 'b']);
      expect(w.store.game().events![0].teamId).toBe('t2');
    });

    it('"Swap captains": the people change sides, yellow stays on the left, red on the right (owner 2026-12-19)', () => {
      const w = setup();
      draft(w);
      w.store.setEvents([
        { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      w.click('2 · Captains');
      const before = cards(w);

      w.click('Swap captains');

      expect(w.store.teamsEntities().map(t => t.id)).toEqual(['t1', 't2']);
      expect(cards(w)).toEqual(before);
      expect(captainOf(w, 't1')).toBe('c');
      expect(captainOf(w, 't2')).toBe('a');
      expect(squad(w, 't1')).toEqual(['c', 'd']);
      expect(w.store.game().events![0].teamId).toBe('t2');
    });

    it('"Swap captains" moves a lone captain to the other colour', () => {
      const w = setup();
      w.click('2 · Captains');
      w.pick('wz-cap-t1', 'a');

      w.click('Swap captains');

      expect(captainOf(w, 't2')).toBe('a');
      expect(captainOf(w, 't1')).toBeUndefined();
    });

    it('the pick buttons keep the colour of their team and the order of the first step (owner 2026-12-19)', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      const buttons = () =>
        [
          ...w.el.querySelectorAll<HTMLButtonElement>(
            '.wz-pool button[aria-label^="Add P-b to"]',
          ),
        ].map(b => [
          b.getAttribute('aria-label'),
          b.style.getPropertyValue('--team'),
          b.textContent!.trim(),
        ]);
      const before = buttons();
      // Only a plus in the colour of the team: the name is in the label (owner 2026-12-20)
      expect(before).toEqual([
        ['Add P-b to Team P-a', 'var(--sfl-team-yellow)', ''],
        ['Add P-b to Team P-c', 'var(--sfl-team-red)', ''],
      ]);

      w.click('Add P-d to Team P-a');

      expect(buttons()).toEqual(before);
    });

    it('the left card picks first, the right one second: both are marked (owner 2026-12-19)', () => {
      const w = setup();
      w.click('2 · Captains');

      const marks = [
        ...w.el.querySelectorAll<HTMLElement>('section.wz-team [data-draft]'),
      ].map(m => [m.dataset['draft'], m.textContent?.trim()]);
      expect(marks).toEqual([
        ['first', 'First draft'],
        ['second', 'Second draft'],
      ]);
    });

    it('"Swap colours": yellow and red change places, the people, the goals and the draft order stay', () => {
      const w = setup();
      draft(w);
      w.store.setEvents([
        { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      w.click('2 · Captains');
      expect(cards(w)).toEqual([
        { id: 'wz-team-t1', colour: 'var(--sfl-team-yellow)' },
        { id: 'wz-team-t2', colour: 'var(--sfl-team-red)' },
      ]);

      w.click('Swap colours');

      expect(cards(w)).toEqual([
        { id: 'wz-team-t1', colour: 'var(--sfl-team-red)' },
        { id: 'wz-team-t2', colour: 'var(--sfl-team-yellow)' },
      ]);
      const heads = [...w.el.querySelectorAll('section.wz-team h3')].map(h =>
        h.textContent?.trim(),
      );
      expect(heads).toEqual(['Red', 'Yellow']);
      expect(w.store.teamsEntities().map(t => t.id)).toEqual(['t1', 't2']);
      expect(captainOf(w, 't1')).toBe('a');
      expect(squad(w, 't1')).toEqual(['a', 'b']);
      expect(w.store.game().events![0].teamId).toBe('t1');

      w.click('Swap colours');
      expect(cards(w)[0].colour).toBe('var(--sfl-team-yellow)');
    });

    it('teams of an old game without a colour get theirs written down on "Swap colours"', () => {
      const w = setup();
      w.store.updateTeams([
        { id: 't1', name: 'BMW' },
        { id: 't2', name: 'HONDA' },
      ] as never);
      w.click('2 · Captains');

      w.click('Swap colours');

      expect(w.store.teamsEntities().map(t => [t.id, t.color])).toEqual([
        ['t1', 'RED'],
        ['t2', 'YELLOW'],
      ]);
    });

    it('a team is called by its colour, the names BMW and HONDA are not shown (S10.103)', () => {
      const w = setup();
      w.click('2 · Captains');

      const heads = [...w.el.querySelectorAll('section.wz-team h3')].map(h =>
        h.textContent?.trim(),
      );
      expect(heads).toEqual(['Yellow', 'Red']);
      expect(w.el.textContent).not.toMatch(/BMW|HONDA/);
    });

    it('a saved game has no way to be deleted, only to be corrected (S10.156)', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      w.click('8 · Review');
      expect(w.el.querySelector('sfl-wizard-review-step')).not.toBeNull();
      expect(w.el.textContent).not.toMatch(/delete/i);
    });

    it('while somebody else edits the game, its fields are locked', () => {
      const w = setup('busy', { season: '2026', number: '3' }, [complete]);
      const link = w.el.querySelector('#wz-link') as HTMLInputElement;
      expect(link.matches(':disabled')).toBe(true);
      // The steps can still be looked through
      w.click('8 · Review');
      expect(w.el.querySelector('sfl-wizard-review-step')).not.toBeNull();
    });

    it('the review of a game with every step done lists no problems', () => {
      const w = setup();
      fill(w);
      w.click('8 · Review');
      expect(
        w.el.querySelector('[aria-label="Problems that block saving"]'),
      ).toBeNull();
    });
  });

  describe('the review (board Review)', () => {
    it('each check says what it found; one not done has a button to its step', () => {
      const w = setup();
      fill(w);
      // Two goals, one placed: the order is not complete
      w.click('4 · Statistics');
      w.click('Add one goal for P-a');
      w.click('Add one goal for P-a');
      w.store.setEvents([
        { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      w.click('8 · Review');
      const checks = w.el.querySelector('[data-menu-panel="todos"]')!;
      // The captains are named under their check
      expect(checks.textContent).toContain('P-a and P-c');
      expect(
        checks.querySelector(
          'button[aria-label="Fix: One captain in each team"]',
        ),
      ).toBeNull();
      // An order not complete is still empty, not a broken rule: the icon waits
      expect(
        checks
          .querySelector('[data-publish-check="order"]')!
          .getAttribute('data-state'),
      ).toBe('pending');
      const icon = w.el.querySelector('[data-menu-button="todos"]')!;
      expect(icon.getAttribute('data-tone')).toBe('open');

      (icon as HTMLButtonElement).click();
      w.fixture.detectChanges();
      w.click('Fix: The goal order');
      expect(w.el.querySelector('sfl-wizard-order-step')).not.toBeNull();
      // The panel closes once the step is open
      expect(
        (w.el.querySelector('[data-menu-panel="todos"]') as HTMLElement).hidden,
      ).toBe(true);
    });

    it('a broken rule turns the icon red and counts as a problem', () => {
      const w = setup();
      fill(w);
      w.store.setEvents([
        { n: 1, kind: 'goal', teamId: 't1', authorId: 'a', assistIds: [] },
      ]);
      w.click('8 · Review');
      const icon = w.el.querySelector('[data-menu-button="todos"]')!;
      expect(icon.getAttribute('data-tone')).toBe('error');
      expect(
        w.el
          .querySelector('[data-publish-check="order"]')
          ?.getAttribute('data-state'),
      ).toBe('error');
    });

    it('the review has no MVP card and no badge «by hand»: the MVPs are in the table', () => {
      const w = setup();
      fill(w, false);
      beforeMedals(w);
      w.click('4 · Statistics');
      (
        w.el.querySelector('input[aria-label="MVP P-b"]') as HTMLInputElement
      ).click();
      w.fixture.detectChanges();
      w.click('8 · Review');

      const review = w.el.querySelector('sfl-wizard-review-step')!;
      expect(review.querySelector('[aria-labelledby="wz-mvp-h"]')).toBeNull();
      expect(review.textContent).not.toContain('by hand');
      expect(
        w.el.querySelector('[data-publish-check="mvp"]')!.textContent,
      ).toContain('P-b');
    });

    it('a saved draft links to the confirmation', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      w.click('8 · Review');
      const link = [...w.el.querySelectorAll('a')].find(x =>
        x.textContent?.includes('Go to confirmation'),
      )!;
      expect(link.getAttribute('href')).toBe('/admin/review');
    });

    it('Confirm says in its hint what publishing changes: the players, the plus-minus of the teams, the MVPs', () => {
      const w = setup();
      fill(w, false);
      beforeMedals(w);
      w.click('4 · Statistics');
      w.click('Add one header for P-a');
      (
        w.el.querySelector('input[aria-label="MVP P-a"]') as HTMLInputElement
      ).click();
      w.fixture.detectChanges();
      w.click('8 · Review');

      expect(w.el.querySelector('[aria-labelledby="wz-effect-h"]')).toBeNull();
      expect(w.state.publishEffect()).toBe(
        '4 players get a game · plus-minus +2 / −2 · 1 MVP',
      );
    });
  });

  describe('Confirm on every step (S10.142)', () => {
    const confirmButton = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('.wz-vote button') as HTMLButtonElement;

    it('there is no "Save and close": the game is saved by itself', () => {
      const w = setup();
      expect(
        [...w.el.querySelectorAll('button')].some(b =>
          b.textContent?.includes('Save and close'),
        ),
      ).toBe(false);
    });

    it('a new game is saved first: Confirm waits and says why', () => {
      const w = setup();
      draft(w);
      expect(confirmButton(w).disabled).toBe(true);
      expect(w.el.querySelector('#wz-vote-why')?.textContent).toContain(
        'saved first',
      );
    });

    it('the creator sends the saved game to review from any step; changes not saved go first', () => {
      const w = setup('held', { season: '2026', number: '3' }, [
        { ...complete, createdBy: 'me' },
      ]);
      expect(w.el.querySelector('[data-publication]')?.textContent).toContain(
        'Draft',
      );
      w.store.updateGameFields({ kornatovskyNote: 'A late change' });
      w.fixture.detectChanges();
      expect(confirmButton(w).disabled).toBe(false);
      expect(confirmButton(w).title).toContain('sends the game to review');

      confirmButton(w).click();
      w.fixture.detectChanges();

      expect(w.games.update).toHaveBeenCalled();
      expect(w.games.confirm).toHaveBeenCalledWith('g1', undefined);
      expect(w.games.update.mock.invocationCallOrder.at(-1)).toBeLessThan(
        w.games.confirm.mock.invocationCallOrder[0],
      );
      expect(w.el.querySelector('[data-publication]')?.textContent).toContain(
        'On review',
      );
      expect(w.el.querySelector('[data-publication]')?.textContent).toContain(
        '1 of 2',
      );
      // Confirmed once: the button waits for another person
      expect(confirmButton(w).disabled).toBe(true);
      expect(w.el.querySelector('#wz-vote-why')?.textContent).toContain(
        'waits for another person',
      );
    });

    it('a draft of somebody else waits for its creator', () => {
      const w = setup('held', { season: '2026', number: '3' }, [
        { ...complete, createdBy: 'ann' },
      ]);
      expect(confirmButton(w).disabled).toBe(true);
      expect(w.el.querySelector('#wz-vote-why')?.textContent).toContain(
        'creator confirms it first',
      );
    });

    it('another person publishes a game on review, a checker who changed it too', () => {
      const w = setup('held', { season: '2026', number: '3' }, [
        {
          ...complete,
          status: 'review',
          createdBy: 'ann',
          editors: ['ann', 'me'],
          confirmations: [{ accountId: 'ann', name: 'Ann', at: 'x' }],
        },
      ]);
      expect(confirmButton(w).disabled).toBe(false);
      expect(confirmButton(w).title).toContain('publishes the game');
    });

    it('a change of a checker makes it a draft: his vote is refused, the page keeps the saved version (S13.6)', () => {
      const review = {
        ...complete,
        status: 'review',
        createdBy: 'ann',
        version: 4,
        confirmations: [{ accountId: 'ann', name: 'Ann', at: 'x' }],
      };
      const w = setup('held', { season: '2026', number: '3' }, [review]);
      w.games.update.mockReturnValue(
        of({ ...review, status: 'draft', version: 5, confirmations: [] }),
      );
      w.games.confirm.mockReturnValue(
        throwError(() => new Error('The creator confirms it first')) as never,
      );
      w.store.updateGameFields({ kornatovskyNote: 'A fix' });
      w.fixture.detectChanges();

      confirmButton(w).click();
      w.fixture.detectChanges();

      expect(w.games.confirm).toHaveBeenCalledWith('g1', 5);
      expect((w.store.game() as { version?: number }).version).toBe(5);
      expect(w.el.querySelector('[data-publication]')?.textContent).toContain(
        'Draft',
      );
      expect(confirmButton(w).disabled).toBe(true);
    });

    it('does not confirm while somebody else holds the lease, and tells who', () => {
      const w = setup('busy', { season: '2026', number: '3' }, [
        { ...complete, createdBy: 'me' },
      ]);
      expect(w.el.querySelector('[role="alert"]')?.textContent).toContain(
        'Anna',
      );
      expect(confirmButton(w).disabled).toBe(true);
    });
  });

  describe('reviewer edits (S10.158)', () => {
    const review = {
      ...complete,
      status: 'review',
      createdBy: 'ann',
      version: 4,
      confirmations: [{ accountId: 'ann', name: 'Ann', at: 'x' }],
    };
    const change = (after: number) => ({
      field: 'goalsByFoot',
      playerId: 'a',
      teamId: 't1',
      before: 0,
      after,
    });
    const history = {
      versions: [
        {
          n: 1,
          by: 'me',
          name: 'Me',
          startedAt: '2026-11-21T10:00:00.000Z',
          at: '2026-11-21T10:00:00.000Z',
          changes: null,
        },
        {
          n: 2,
          by: 'bob',
          name: 'Bob',
          startedAt: '2026-11-21T11:00:00.000Z',
          at: '2026-11-21T11:00:00.000Z',
          changes: [change(2)],
        },
      ],
      votedFor: 1,
      since: [{ ...change(2), n: 2 }],
    };
    const open = (game: object, answer: object = history) => {
      const w = setup('held', { season: '2026', number: '3' }, [game]);
      w.games.history.mockReturnValue(of(answer));
      return w;
    };
    const openPanel = (w: ReturnType<typeof setup>) => {
      (
        w.el.querySelector('[data-menu-button="todos"]') as HTMLButtonElement
      ).click();
      w.fixture.detectChanges();
      return w.el.querySelector('[data-reviewer-edits]') as HTMLDetailsElement;
    };
    const confirmButton = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('.wz-vote button') as HTMLButtonElement;

    it('are read once "To check" is opened: folded, with a counter and who changed what', () => {
      const w = open({ ...complete, createdBy: 'me' });
      expect(w.games.history).not.toHaveBeenCalled();

      const section = openPanel(w);
      expect(w.games.history).toHaveBeenCalledExactlyOnceWith('g1');
      expect(section.open).toBe(false);
      expect(section.querySelector('.count')?.textContent?.trim()).toBe('1');
      const line = section.querySelector('[data-change]') as HTMLButtonElement;
      expect(line.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        'P-a · goals by foot: 0 → 2 · Bob',
      );
      // Information only: the vote is not stopped by it
      expect(confirmButton(w).disabled).toBe(false);

      line.click();
      w.fixture.detectChanges();
      expect(w.state.step()).toBe(3);
    });

    it('before the first vote the whole history is shown by versions, mine as "you"', () => {
      const w = open(
        { ...complete, createdBy: 'me' },
        { ...history, votedFor: null, since: null },
      );
      const section = openPanel(w);
      expect(section.textContent).toContain('You have not voted yet');
      const versions = [...section.querySelectorAll('[data-version]')].map(v =>
        v.querySelector('summary')!.textContent!.trim(),
      );
      expect(versions[0]).toMatch(/^Bob · .* · 1 change$/);
      expect(versions[1]).toMatch(/^you · .* · created the game$/);
    });

    it('a game saved before the history says so', () => {
      const w = open(complete, { versions: [], votedFor: null, since: null });
      expect(openPanel(w).textContent).toContain('No history yet');
    });

    it('a failed read is told and tried again', () => {
      const w = open(complete);
      w.games.history.mockReturnValueOnce(throwError(() => new Error('down')));
      const section = openPanel(w);
      expect(section.textContent).toContain('was not loaded');
      w.click('Try again');
      expect(section.querySelector('[data-change]')).not.toBeNull();
    });

    describe('the first change of a game somebody else sent to review', () => {
      const edit = (w: ReturnType<typeof setup>, halfTimeAfter = 1) => {
        w.store.updateGameFields({ halfTimeAfter });
        w.fixture.detectChanges();
      };

      it('a text is not asked about: the confirmation stays (S10.226)', () => {
        vi.useFakeTimers();
        try {
          const w = open(review);
          w.store.updateGameFields({ description: 'A cold evening' });
          w.fixture.detectChanges();
          expect(w.dialog.open).not.toHaveBeenCalled();
          vi.advanceTimersByTime(4100);
          expect(w.games.update).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
        }
      });

      it('is asked about and not saved until the answer', () => {
        vi.useFakeTimers();
        try {
          const w = open(review);
          expect(w.dialog.open).not.toHaveBeenCalled();
          edit(w);
          expect(w.dialog.open).toHaveBeenCalledTimes(1);
          expect(JSON.stringify(w.dialog.open.mock.calls[0][1])).toContain(
            'goes back to its author',
          );
          vi.advanceTimersByTime(10_000);
          expect(w.games.update).not.toHaveBeenCalled();

          w.answer.next(true);
          w.fixture.detectChanges();
          expect(w.games.update).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
        }
      });

      it('"Ask a question" drops the change and opens "To check"', () => {
        const w = open(review);
        edit(w);
        w.answer.next(false);
        w.fixture.detectChanges();
        expect(w.store.hasChanges()).toBe(false);
        expect(w.games.update).not.toHaveBeenCalled();
        expect(
          (w.el.querySelector('[data-menu-panel="todos"]') as HTMLElement)
            .hidden,
        ).toBe(false);
      });

      it('once agreed it is not asked again; the own game is never asked about', () => {
        const w = open(review);
        edit(w);
        w.games.update.mockReturnValue(new Subject());
        w.answer.next(true);
        edit(w, 2);
        expect(w.dialog.open).toHaveBeenCalledTimes(1);

        const own = open({ ...review, createdBy: 'me' });
        edit(own);
        expect(own.dialog.open).not.toHaveBeenCalled();
      });
    });

    it('after my change the button sends the game back to the author', () => {
      const w = open({
        ...review,
        status: 'draft',
        confirmations: [],
        editors: ['ann', 'me'],
        returnedBy: 'me',
      });
      expect(confirmButton(w).textContent?.trim()).toBe(
        'Send back to the author',
      );
      expect(confirmButton(w).disabled).toBe(false);
      w.games.confirm.mockReturnValue(
        of({
          ...review,
          confirmations: [{ accountId: 'me', name: 'Me', at: 'x' }],
        }) as never,
      );
      confirmButton(w).click();
      w.fixture.detectChanges();
      expect(w.games.confirm).toHaveBeenCalledWith('g1', 4);
      expect(TestBed.inject(MatSnackBar).open).toHaveBeenCalledWith(
        'Sent back to the author',
        undefined,
        expect.anything(),
      );
    });

    it('the author publishes the game sent back to him', () => {
      const w = open({
        ...review,
        createdBy: 'me',
        confirmations: [{ accountId: 'bob', name: 'Bob', at: 'x' }],
      });
      expect(confirmButton(w).textContent?.trim()).toBe('Confirm');
      expect(confirmButton(w).title).toContain('publishes the game');
    });
  });

  it('the review shows the estimate, marked as an estimate, once both squads exist', () => {
    // The numbers of the players are of S25/26: that season is the working one
    localStorage.setItem(
      WORKING_SEASON_KEY,
      JSON.stringify({ season: 2026, chosenIn: 2027 }),
    );
    const w = setup();
    w.click('8 · Review');
    expect(w.el.querySelector('[aria-label="Win chance estimate"]')).toBeNull();

    fill(w);
    w.click('1 · Game');
    w.saturday('2026-01-03');
    w.click('8 · Review');

    const text = w.el.querySelector(
      '[aria-label="Win chance estimate"]',
    )!.textContent!;
    const [a, b] = [...text.matchAll(/(\d+)%/g)].map(m => Number(m[1]));
    expect(text).toContain('estimate');
    expect(a + b).toBe(100);
    // a (40 points) plays for the yellow team: stronger squad
    expect(a).toBeGreaterThan(b);
    expect(w.el.textContent).toContain('not a bet');
  });

  it('the review of a published game shows the forecast of its publication (S10.148)', () => {
    const w = setup('busy', { season: '2026', number: '3' }, [
      {
        ...complete,
        status: 'published',
        playedAt: new Date(complete.playedAt),
        metadata: {
          forecast: { ancient: { expected: [23, 77], real: [53, 47] } },
        },
      },
    ]);
    w.click('8 · Review');

    const text = w.el.querySelector(
      '[aria-label="Win chance estimate"]',
    )!.textContent!;
    const percents = [...text.matchAll(/(\d+)%/g)].map(m => m[1]);
    expect(percents.slice(0, 2)).toEqual(['23', '77']);
  });

  describe('a published game takes its additions without a revoke (S10.226)', () => {
    const published = {
      ...complete,
      status: 'published',
      playedAt: new Date(complete.playedAt),
      version: 7,
    };
    const open = (query: Record<string, string> = {}, roles = ['ADMIN']) => {
      const w = setup(
        'busy',
        { season: '2026', number: '3' },
        [published],
        query,
        roles,
      );
      w.fixture.detectChanges();
      return w;
    };
    const question = (w: ReturnType<typeof setup>) =>
      (
        w.dialog.open.mock.calls[0] as [
          unknown,
          { data: Record<string, string> },
        ]
      )[1].data;
    const glowing = (w: ReturnType<typeof setup>) =>
      [...w.el.querySelectorAll('.wz-steps .k-changeable')].map(b =>
        b.textContent!.trim().slice(0, 1),
      );

    it('says first what can be changed, and leads there', () => {
      const w = open();
      const { title, text, confirmLabel } = question(w);
      expect(title).toBe('Game is published');
      expect(text.indexOf('can be changed right here')).toBeLessThan(
        text.indexOf('revoke the publication'),
      );
      expect(confirmLabel).toBe('Add photos');
      expect(w.el.querySelector('[data-published]')?.textContent).toContain(
        'keeps its confirmations',
      );
      expect(w.el.textContent).not.toMatch(/is editing/);

      w.answer.next(true);
      w.fixture.detectChanges();
      expect(w.el.querySelector('sfl-wizard-media-step')).not.toBeNull();
      expect(w.navigate).not.toHaveBeenCalledWith(['/admin/games']);
    });

    it('a link to a step opens it without a question', () => {
      expect(open({ step: '5' }).dialog.open).not.toHaveBeenCalled();
    });

    it('the steps with something to change glow, the confirmed ones are locked', () => {
      const w = open();
      expect(glowing(w)).toEqual(['1', '6', '7']);

      const off = (selector: string) =>
        w.el.querySelector(selector)!.matches(':disabled');
      expect(off('#wz-skipped')).toBe(true);
      expect(off('sfl-saturday-picker button')).toBe(true);
      expect(off('#wz-link')).toBe(false);
      expect(off('#wz-review')).toBe(false);
      expect(off('#wz-note')).toBe(false);
      for (const step of ['2 ·', '3 ·', '4 ·', '5 ·']) {
        w.click(step);
        expect(off('fieldset.wz-lock'), step).toBe(true);
      }
      w.click('6 ·');
      expect(off('#wz-description')).toBe(false);
    });

    it('a draft has no glowing steps', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      expect(glowing(w)).toEqual([]);
    });

    it('saves by itself only what changed, never the whole game', () => {
      vi.useFakeTimers();
      try {
        const w = open();
        w.games.updateAdditions.mockReturnValue(
          of({ ...published, description: 'A cold evening', version: 8 }),
        );
        w.answer.next(false);
        w.click('6 ·');
        w.type('wz-description', 'A cold evening');
        vi.advanceTimersByTime(4100);
        w.fixture.detectChanges();

        expect(w.games.updateAdditions).toHaveBeenCalledExactlyOnceWith(
          'g1',
          { description: 'A cold evening' },
          7,
        );
        expect(w.games.update).not.toHaveBeenCalled();
        expect(w.store.additions()).toEqual({});

        vi.advanceTimersByTime(10_000);
        expect(w.games.updateAdditions).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('a wrong link is not sent', () => {
      const w = open();
      w.type('wz-link', 'https://example.com');
      expect(
        w.el.querySelector<HTMLElement>('[data-save]')?.dataset['save'],
      ).toBe('invalid');
      expect(isObservable(w.state.canLeave())).toBe(true);
    });

    it('a closed season keeps the game as it is', () => {
      const w = open();
      w.lease.closed.set(true);
      w.fixture.detectChanges();
      expect(
        w.el.querySelector<HTMLTextAreaElement>('#wz-note')!.disabled,
      ).toBe(true);
      expect(w.el.textContent).toContain('is closed');
    });

    it('who only checks changes the photos and the tags, not the texts', () => {
      const w = open({}, ['MODERATOR']);
      expect(glowing(w)).toEqual(['6', '7']);
      w.click('6 ·');
      expect(
        w.el.querySelector<HTMLTextAreaElement>('#wz-description')!.disabled,
      ).toBe(true);
    });
  });

  it('a game somebody else is editing still takes photos and tags (S10.226)', () => {
    const w = setup('busy', { season: '2026', number: '3' }, [complete]);
    expect(w.state.mediaLocked()).toBe(false);
    expect(w.state.tagsLocked()).toBe(false);
    expect(w.state.additionsLocked()).toBe(true);
  });

  describe('a game another admin is editing (S10.143)', () => {
    const open = (lease: 'held' | 'busy' = 'busy') =>
      setup(lease, { season: '2026', number: '3' }, [complete]);
    const snack = () =>
      TestBed.inject(MatSnackBar).open as ReturnType<typeof vi.fn>;

    it('asks once: back to the games or stay and look; nothing happens by itself', () => {
      const w = open();
      w.fixture.detectChanges();

      expect(w.dialog.open).toHaveBeenCalledTimes(1);
      const [, config] = w.dialog.open.mock.calls[0] as [
        unknown,
        {
          data: Record<string, string>;
          role: string;
          restoreFocus: string;
        },
      ];
      expect(config.role).toBe('alertdialog');
      expect(config.data['title']).toBe('Game is locked');
      expect(config.data['text']).toContain('Anna is editing this game');
      expect(config.data['confirmLabel']).toBe('Back to games');
      expect(config.data['cancelLabel']).toBe('Stay and look');
      // The link that opened the wizard is gone: the focus goes to the page (S11.15)
      expect(config.restoreFocus).toBe('#main main');
      expect(w.navigate).not.toHaveBeenCalledWith(['/admin/games']);
    });

    it('names the season by both years in the title and over the score (S10.97)', () => {
      const w = open('held');
      expect(w.el.querySelector('h1')?.textContent).toContain('season S25/26');
      expect(w.el.querySelector('[data-where]')?.textContent).toContain(
        'Season S25/26',
      );
    });

    it('"Back to games" goes to the list of games', () => {
      const w = open();
      w.answer.next(true);
      expect(w.navigate).toHaveBeenCalledWith(['/admin/games']);
    });

    it('"Stay and look": every field is locked, the to-do list stays open', () => {
      const w = open();
      w.answer.next(false);
      w.fixture.detectChanges();

      expect(w.navigate).not.toHaveBeenCalledWith(['/admin/games']);
      expect(w.el.querySelector('[role="alert"]')?.textContent).toContain(
        'only "To check" stays open',
      );
      expect(w.el.querySelector('#wz-link')!.matches(':disabled')).toBe(true);

      // The note of the staff is a part of the game: locked in its menu as well
      const menu = (id: string) => {
        (
          w.el.querySelector(`[data-menu-button="${id}"]`) as HTMLButtonElement
        ).click();
        w.fixture.detectChanges();
      };
      w.click('2 · Captains');
      menu('note');
      const note = w.el.querySelector(
        '#wz-menu-note textarea',
      ) as HTMLTextAreaElement;
      expect(note.disabled).toBe(true);

      menu('todos');
      const todo = w.el.querySelector(
        '#wz-menu-todos input:not([type="checkbox"]), #wz-menu-todos textarea',
      ) as HTMLInputElement;
      expect(todo.disabled).toBe(false);
      expect(todo.closest('fieldset')).toBeNull();
    });

    it('the game freed while it asks: the question goes, the game can be edited', () => {
      const w = open();
      w.lease.state.set('held');
      w.fixture.detectChanges();

      expect(w.dialogRef.close).toHaveBeenCalled();
      // The question closed by the page is not a choice
      w.answer.next(undefined);
      expect(w.navigate).not.toHaveBeenCalledWith(['/admin/games']);
      expect(
        (w.el.querySelector('#wz-link') as HTMLInputElement).closest('fieldset')
          ?.disabled,
      ).toBe(false);
    });

    it('the game freed while one looks: says it can be edited now', () => {
      const w = open();
      w.answer.next(false);
      w.fixture.detectChanges();
      snack().mockClear();

      w.lease.state.set('held');
      w.fixture.detectChanges();

      expect(snack().mock.calls.map(c => c[0])).toContain(
        'The game is free: you can edit it',
      );
    });

    it('does not ask about a game the admin holds', () => {
      const w = open('held');
      w.fixture.detectChanges();
      expect(w.dialog.open).not.toHaveBeenCalled();
    });
  });

  describe('the stage of the game in the header and on the toolbar (S10.145)', () => {
    const stageIn = (w: ReturnType<typeof setup>) =>
      w.el
        .querySelector('[data-publication] [data-stage]')
        ?.getAttribute('data-stage');
    const toolbar = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('button[data-game-stage]') as HTMLButtonElement;

    it('a new game: a passed Saturday has no record, the next game day is Next, a later one No game yet', () => {
      const w = setup();
      // Today is Friday 18 Dec; a new game opens on the Saturday before
      expect(stageIn(w)).toBe('missing');

      w.saturday('2026-12-19');
      expect(stageIn(w)).toBe('next');
      expect(toolbar(w).dataset['gameStage']).toBe('next');
      expect(toolbar(w).textContent).toContain('Next');

      w.saturday('2027-01-09');
      expect(stageIn(w)).toBe('later');
      expect(w.el.querySelector('[data-publication]')?.textContent).toContain(
        'No game yet',
      );
    });

    it('a saved game not filled is a Draft to finish', () => {
      const noCaptains = {
        ...stored,
        statistics: lineup.map(l => ({ ...l, isCaptain: false })),
      };
      const w = setup('held', { season: '2026', number: '3' }, [noCaptains]);
      expect(stageIn(w)).toBe('draft');
      expect(
        w.el.querySelector('[data-publication] [data-mine]')?.textContent,
      ).toContain('To finish');
    });

    it('a filled draft of mine is my turn; the toolbar icon opens the review', () => {
      const w = setup('held', { season: '2026', number: '3' }, [
        { ...complete, createdBy: 'me' },
      ]);
      expect(stageIn(w)).toBe('draft');
      expect(
        w.el.querySelector('[data-publication] [data-mine]')?.textContent,
      ).toContain('Your turn');

      toolbar(w).click();
      w.fixture.detectChanges();
      expect(w.el.querySelector('sfl-wizard-review-step')).not.toBeNull();
    });

    it('a published game is Published', () => {
      // The service gives dates as Date: the activity of the league reads published games
      const w = setup('none', { season: '2026', number: '3' }, [
        { ...complete, status: 'published', playedAt: new Date(2026, 10, 21) },
      ]);
      expect(stageIn(w)).toBe('published');
      expect(toolbar(w).textContent).toContain('Published');
    });
  });

  describe('the state of the saving on the toolbar (S10.144)', () => {
    const open = (lease: 'held' | 'busy' = 'held') =>
      setup(lease, { season: '2026', number: '3' }, [complete]);
    const button = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('button[data-save]') as HTMLButtonElement;
    const change = (w: ReturnType<typeof setup>, note = 'changed') => {
      w.store.updateGameFields({ kornatovskyNote: note });
      w.fixture.detectChanges();
    };

    it('a loaded game is saved: a check', () => {
      const w = open();
      expect(button(w).dataset['save']).toBe('saved');
      expect(button(w).textContent).toContain('Saved');
      expect(button(w).getAttribute('aria-disabled')).toBe('true');
    });

    it('a change asks to be saved; a press saves at once and the check comes with the answer', () => {
      const w = open();
      w.games.update.mockReturnValue(
        of({ ...complete, kornatovskyNote: 'changed' }),
      );
      change(w);
      expect(button(w).dataset['save']).toBe('pending');
      expect(button(w).textContent).toContain('Save now');

      button(w).click();
      w.fixture.detectChanges();

      expect(w.games.update).toHaveBeenCalledTimes(1);
      expect(button(w).dataset['save']).toBe('saved');
    });

    it('no check before the server answers: saving, then the failure to try again', () => {
      const w = open();
      const answer = new Subject<unknown>();
      w.games.update.mockReturnValue(answer);
      change(w);
      button(w).click();
      w.fixture.detectChanges();
      expect(button(w).dataset['save']).toBe('saving');
      expect(button(w).getAttribute('aria-busy')).toBe('true');

      answer.error({ code: 'NETWORK', message: 'down' });
      w.fixture.detectChanges();
      expect(button(w).dataset['save']).toBe('failed');
      expect(button(w).textContent).toContain('Save again');
    });

    it('a change the server would refuse says why; read only is an eye', () => {
      const w = open();
      w.store.updateGameFields({ kornatovskyLink: 'not a link' });
      w.fixture.detectChanges();
      expect(button(w).dataset['save']).toBe('invalid');

      const busy = open('busy');
      expect(button(busy).dataset['save']).toBe('readonly');
      expect(button(busy).textContent).toContain('Read only');
    });

    it('a leave with changes that can be saved goes on: the page sends them', () => {
      const w = open();
      change(w);
      expect(w.state.canLeave()).toBe(true);
      expect(w.dialog.open).not.toHaveBeenCalled();
    });

    it('a leave with changes that cannot be saved asks first', async () => {
      const w = open();
      w.store.updateGameFields({ kornatovskyLink: 'not a link' });
      w.fixture.detectChanges();

      const asked = w.state.canLeave();
      expect(isObservable(asked)).toBe(true);
      const [, config] = w.dialog.open.mock.calls[0] as [
        unknown,
        { data: Record<string, string> },
      ];
      expect(config.data['title']).toBe('Changes are not saved');
      expect(config.data['confirmLabel']).toBe('Leave without saving');
      expect(config.data['cancelLabel']).toBe('Stay');

      const decided = firstValueFrom(asked as Observable<boolean>);
      w.answer.next(false);
      expect(await decided).toBe(false);
    });

    it('closing the tab with changes not sent asks the browser to warn', () => {
      const w = open();
      const quiet = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(quiet);
      expect(quiet.defaultPrevented).toBe(false);

      change(w);
      const warned = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(warned);
      expect(warned.defaultPrevented).toBe(true);
    });
  });

  describe('autosave of a saved draft (S10.54)', () => {
    const edit = (lease: 'held' | 'busy') =>
      setup(lease, { season: '2026', number: '3' });

    it('saves a few seconds after the last change, once', () => {
      vi.useFakeTimers();
      try {
        const w = edit('held');
        vi.advanceTimersByTime(5000);
        w.fixture.detectChanges();
        w.games.update.mockClear();

        w.click('1 · Game');
        w.saturday('2026-01-10');
        expect(w.el.textContent).toContain('Saved on its own');
        vi.advanceTimersByTime(4100);

        expect(w.games.update).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not save when somebody else holds the lease', () => {
      vi.useFakeTimers();
      try {
        const w = edit('busy');
        vi.advanceTimersByTime(5000);
        // The fields are locked; a change that still reaches the store is not saved
        w.store.updateGameFields({ kornatovskyNote: 'changed' });
        w.fixture.detectChanges();
        vi.advanceTimersByTime(5000);

        expect(w.games.update).not.toHaveBeenCalled();
        expect(w.el.textContent).toContain('Read only');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('hides the rare players of the draft until asked, when the history tells who is active (S10.84)', () => {
    const recent = {
      ...stored,
      id: 'g0',
      status: 'published',
      playedAt: new Date(),
      statistics: lineup.filter(l => l.playerId !== 'd'),
    };
    const w = setup('none', {}, [recent]);
    captains(w);
    w.click('3 · Draft');
    // a and c are the captains; d has not played lately
    expect(w.el.textContent).toContain('Available players · 1');
    w.click('Filters');
    expect(w.el.textContent).toContain('Show 1 rare players');
    const box = w.el.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    box.click();
    w.fixture.detectChanges();
    expect(w.el.textContent).toContain('Available players · 2');

    w.click('Sort by points');
    w.click('Reset filters');
    expect(
      (w.el.querySelector('input[type="checkbox"]') as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('a newcomer is added from the draft and is found at once, though he has not played (S10.46)', () => {
    const recent = {
      ...stored,
      id: 'g0',
      status: 'published',
      playedAt: new Date(),
      statistics: lineup,
    };
    const w = setup('none', {}, [recent]);
    captains(w);
    w.click('3 · Draft');
    const search = w.el.querySelector<HTMLInputElement>('#wz-search')!;
    search.value = 'Comet';
    search.dispatchEvent(new Event('input'));
    w.fixture.detectChanges();
    expect(w.el.textContent).toContain('Nobody matches');

    const list = [...players];
    w.playersApi.find.mockImplementation(() =>
      of([
        ...list,
        {
          id: 'n',
          displayName: 'Anna K.',
          wholeName: 'Anna Kalna',
          user: { name: 'Anna', surname: 'Kalna', nickname: 'Comet' },
          number: 9,
          isCaptain: false,
        },
      ]),
    );
    w.click('Add “Comet” to the league');
    expect(w.dialog.open.mock.calls.at(-1)?.[1]).toMatchObject({
      data: { nickname: 'Comet' },
    });
    (w.answer as unknown as Subject<string>).next('Comet');
    w.fixture.detectChanges();
    expect(
      [...w.el.querySelectorAll('.wz-pool-list li b')].map(b =>
        b.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Anna Kalna New']);
    // He is in the league now: the button no longer offers his name
    expect(w.el.querySelector('[data-add-player]')?.textContent).toContain(
      'Add a new player',
    );
    // An old game is about its own time: nobody is new in it
    w.store.updateGameFields({ season: 2015 });
    w.fixture.detectChanges();
    expect(w.el.querySelector('.wz-pool-list sfl-badge')).toBeNull();
  });

  it('a list that does not load after the adding is said, the draft stays (S10.46)', () => {
    const w = setup();
    captains(w);
    w.click('3 · Draft');
    w.playersApi.find.mockImplementation(() =>
      throwError(() => new Error('down')),
    );
    w.click('Add a new player to the league');
    (w.answer as unknown as Subject<string>).next('Comet');
    w.fixture.detectChanges();
    expect(w.el.querySelectorAll('.wz-pool-list li b').length).toBe(2);
  });

  it('who may not keep players has no button to add one (S10.46)', () => {
    const w = setup('none', {}, [stored], {}, ['MODERATOR']);
    expect(w.el.querySelector('[data-add-player]')).toBeNull();
  });

  it('the draft filters by "is / is not"; the rare switch and the chip "Active" are one choice (S10.84)', () => {
    const recent = {
      ...stored,
      id: 'g0',
      status: 'published',
      playedAt: new Date(),
      statistics: lineup.filter(l => l.playerId !== 'd'),
    };
    const w = setup('none', {}, [recent]);
    captains(w);
    w.click('3 · Draft');
    w.click('Filters');
    const names = () =>
      [...w.el.querySelectorAll('.wz-pool-list li b')].map(b =>
        b.textContent!.trim(),
      );
    const chip = (label: string) =>
      [
        ...w.el.querySelectorAll<HTMLButtonElement>(
          '.wz-filters sfl-filter-chips button',
        ),
      ].find(
        b =>
          b.textContent!.trim() === label ||
          b.getAttribute('aria-label')?.startsWith(label),
      )!;
    const press = (label: string) => {
      chip(label).click();
      w.fixture.detectChanges();
    };
    const rare = () =>
      w.el.querySelector<HTMLInputElement>('.wz-filters [type="checkbox"]')!;
    const dot = () =>
      w.el.querySelector('button[aria-label="Filters"]')!.classList;
    // The active ones by default: that is not a filter somebody set
    expect(chip('Active').getAttribute('aria-pressed')).toBe('true');
    expect(rare().checked).toBe(false);
    expect(names()).toEqual(['P-b']);
    expect(dot()).not.toContain('on');

    press('Active: is,');
    expect(names()).toEqual(['P-d']);
    expect(rare().checked).toBe(true);
    expect(dot()).toContain('on');
    rare().click();
    w.fixture.detectChanges();
    expect(names()).toEqual(['P-b']);
    expect(chip('Active').getAttribute('aria-pressed')).toBe('true');

    press('Active');
    expect(names()).toEqual(['P-b', 'P-d']);
    expect(rare().checked).toBe(true);
    press('Recent captain');
    expect(names()).toEqual([]);
    press('Recent captain: is,');
    expect(names()).toEqual(['P-b', 'P-d']);
    w.click('Reset filters');
    expect(chip('Recent captain').getAttribute('aria-pressed')).toBe('false');
    expect(rare().checked).toBe(true);
    expect(dot()).not.toContain('on');
  });

  it('the statistics step counts each number with − and + (board Stats), own goals too (S10.85)', () => {
    const w = setup();
    draft(w);
    w.click('4 · Statistics');
    const b = () => w.store.statisticsEntities().find(r => r.playerId === 'b')!;
    const minus = () =>
      w.el.querySelector(
        'button[aria-label="Remove one own goal for P-b"]',
      ) as HTMLButtonElement;

    expect(minus().disabled).toBe(true);
    w.click('Add one own goal for P-b');
    w.click('Add one own goal for P-b');
    expect(b().goalsByOwn).toBe(2);
    expect(
      w.el.querySelector('output[aria-label="Own goals of P-b"]')?.textContent,
    ).toContain('2');
    w.click('Remove one own goal for P-b');
    expect(b().goalsByOwn).toBe(1);

    w.click('Add one header for P-b');
    w.click('Add one assist for P-b');
    expect(b()).toMatchObject({ goalsByHead: 1, assists: 1 });
  });

  it('the statistics step shows the points of each action and the number of each player', () => {
    const w = setup();
    draft(w);
    w.click('4 · Statistics');
    const legend = w.el.querySelector('[aria-label="Legend"]')!.textContent;
    for (const item of [
      'goal +1',
      'header +2',
      'penalty +1',
      'own goal −1',
      'assist +1',
    ])
      expect(legend).toContain(item);
    // P-a wears number 1
    const row = [
      ...w.el.querySelectorAll('table.wz-stats tbody tr:not(.wz-team-row)'),
    ].find(tr => tr.textContent?.includes('P-a'))!;
    expect(row.querySelector('.wz-no')?.textContent?.trim()).toBe('1');
  });

  it('keeps the link and the story on the first step (S10.81, S10.39)', () => {
    const w = setup();
    w.type('wz-link', 'https://sport.kornatovsky.lv/game-50/');
    w.type('wz-review', 'A cold day, a late winner.');
    const g = w.store.game();
    expect(g.kornatovskyLink).toBe('https://sport.kornatovsky.lv/game-50/');
    expect(g.kornatovskyNote).toBe('A cold day, a late winner.');
  });

  it('the story has its own step before the review, with the author found among the accounts (S10.128, S10.132)', () => {
    const w = setup('held', { season: '2026', number: '3' }, [complete]);
    expect(
      w.el.querySelector('sfl-wizard-game-step #wz-description'),
    ).toBeNull();
    expect(w.state.steps.slice(-3)).toEqual([
      'Story and tags',
      'Media',
      'Review',
    ]);
    w.state.go(w.state.steps.length - 3);
    w.fixture.detectChanges();
    w.type('wz-description', 'A cold day, a late winner.');
    const author = w.el.querySelector(
      'input[aria-label="Author of the story"]',
    ) as HTMLInputElement;
    author.dispatchEvent(new Event('focus'));
    w.fixture.detectChanges();
    const options = [...w.el.querySelectorAll('[role="option"]')];
    expect(options.map(o => o.textContent?.trim())).toEqual([
      'Ivo P. (Ivo11)',
      'Ola B.',
    ]);
    (options[0] as HTMLElement).click();
    w.fixture.detectChanges();
    const g = w.store.game();
    expect(g.description).toBe('A cold day, a late winner.');
    expect(g.storyAuthorId).toBe('u-ivo');
    expect(w.games.storyAuthors).toHaveBeenCalledTimes(1);
    // The review names the author by the name from the list
    expect(
      w.state.checks().find((c: { text: string }) => c.text === 'The story')
        ?.hint,
    ).toBe('Written by Ivo P. (Ivo11)');
    expect(
      w.el.querySelector('label[for="wz-description"]')?.textContent,
    ).toContain('Story of the game');
    expect(w.state.marks().at(-3)).toBe('ok');
  });

  it('the tags are the first on their step, and an unsaved game is saved from there (S14.3)', () => {
    const first = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('sfl-wizard-story-step > *')!;
    const saved = setup('held', { season: '2026', number: '3' }, [complete]);
    saved.click('6 · Story and tags');
    expect(first(saved).tagName).toBe('SFL-WIZARD-TAGS');
    expect(saved.el.querySelector('sfl-tag-editor')).not.toBeNull();

    TestBed.resetTestingModule();
    const fresh = setup();
    fresh.state.step.set(fresh.state.steps.indexOf('Story and tags'));
    fresh.fixture.detectChanges();
    expect(first(fresh).textContent).toContain('Save the game');
  });

  it('the Story step adds the fans: Recent first, a new fan written down once, and takes one away (S10.141)', () => {
    const w = setup('held', { season: '2026', number: '3' }, [complete]);
    w.state.go(w.state.steps.indexOf('Story and tags'));
    w.fixture.detectChanges();
    expect(w.games.fanOptions).toHaveBeenCalledTimes(1);

    const search = () =>
      w.el.querySelector('input[aria-label="Add a fan"]') as HTMLInputElement;
    search().dispatchEvent(new Event('focus'));
    w.fixture.detectChanges();
    // The player 'a' plays this game: not offered; Recent before Others
    const options = [...w.el.querySelectorAll('[role="option"]')];
    expect(options.map(o => o.textContent?.trim())).toEqual([
      'Anna Ozola',
      'Zoe Kalna',
    ]);
    (options[0] as HTMLElement).click();
    w.fixture.detectChanges();
    expect(w.store.game().fanIds).toEqual(['u-anna']);
    expect(search().value).toBe('');

    // The form opens on demand, its button waits for both names
    const button = (text: string) =>
      [...w.el.querySelectorAll('button')].find(
        b => b.textContent?.trim() === text,
      ) as HTMLButtonElement;
    expect(w.el.querySelector('#wz-fan-name')).toBeNull();
    button('+ New fan').click();
    w.fixture.detectChanges();
    const add = button('Add fan');
    const write = (id: string, value: string) => {
      const input = w.el.querySelector(`#${id}`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      w.fixture.detectChanges();
    };
    write('wz-fan-name', ' Zane ');
    expect(add.disabled).toBe(true);
    write('wz-fan-surname', 'Liepa');
    expect(add.disabled).toBe(false);
    add.click();
    w.fixture.detectChanges();
    expect(w.games.createFan).toHaveBeenCalledWith({
      name: 'Zane',
      surname: 'Liepa',
    });
    expect(w.store.game().fanIds).toEqual(['u-anna', 'u-new']);
    expect(
      [...w.el.querySelectorAll('[data-wizard-fans] li')].map(li =>
        li.textContent?.replace('×', '').trim(),
      ),
    ).toEqual(['Anna Ozola', 'Zane Liepa']);
    expect(
      w.el.querySelectorAll('[data-wizard-fans] [data-fan-mark]').length,
    ).toBe(2);
    expect(w.el.querySelector('#wz-fan-name')).toBeNull();

    (
      w.el.querySelector(
        'button[aria-label="Remove Anna Ozola"]',
      ) as HTMLButtonElement
    ).click();
    w.fixture.detectChanges();
    expect(w.store.game().fanIds).toEqual(['u-new']);
  });

  it('a fan put into a squad is no longer a fan of the game (S10.141)', () => {
    const w = setup('held', { season: '2026', number: '3' }, [complete]);
    w.store.updateGameFields({
      fans: [
        { userId: 'u-a', name: 'P-a', playerId: 'a' },
        { userId: 'u-anna', name: 'Anna O.', playerId: null },
      ],
    });
    expect(w.state.fans().map((f: { userId: string }) => f.userId)).toEqual([
      'u-anna',
    ]);
  });

  it('the fields of sport.kornatovsky.lv are framed apart from the note (S10.103, S10.122)', () => {
    const w = setup();
    const extra = w.el.querySelector('.wz-extra[role="group"]')!;
    expect(extra.querySelector('#wz-extra-h')?.textContent).toContain(
      'sport.kornatovsky.lv',
    );
    expect(extra.querySelector('#wz-link')).not.toBeNull();
    expect(extra.querySelector('#wz-review')).not.toBeNull();
    expect(extra.querySelector('#wz-note')).toBeNull();
  });

  it('the note of the staff is saved with the game and kept apart from the review (S10.103)', () => {
    const w = setup();
    w.type('wz-note', 'Ask Nik about the 2nd goal');
    expect(w.store.game().staffNote).toBe('Ask Nik about the 2nd goal');
    expect(w.store.game().kornatovskyNote).toBe('');
    expect(w.el.textContent).toContain('Not published');
  });

  it('the note of a saved game goes beside every page and follows its text (S10.40)', () => {
    sessionStorage.clear();
    const w = setup('held', { season: '2027', number: '3' }, [
      { ...complete, season: 2027, staffNote: 'Reds 5:4' },
    ]);
    const floating = TestBed.inject(GameNoteStore);
    w.click('4 · Statistics');
    w.el.querySelector<HTMLButtonElement>('[data-menu-button="note"]')!.click();
    w.fixture.detectChanges();
    w.click('Keep it beside every page');
    expect(floating.game()).toMatchObject({
      season: 2027,
      number: 3,
      note: 'Reds 5:4',
    });
    w.type('wz-note-menu', 'Reds 6:4');
    TestBed.tick();
    expect(floating.game()?.note).toBe('Reds 6:4');
  });

  describe('the menus of the toolbar (S10.124)', () => {
    const button = (w: ReturnType<typeof setup>, id: string) =>
      w.el.querySelector(`[data-menu-button="${id}"]`) as HTMLButtonElement;
    const menu = (w: ReturnType<typeof setup>, id: string) =>
      w.el.querySelector(`[data-menu-panel="${id}"]`) as HTMLElement;
    const press = (w: ReturnType<typeof setup>, id: string) => {
      button(w, id).click();
      w.fixture.detectChanges();
      TestBed.tick();
    };

    it('the note is a menu of the steps 2 to 6; the text is kept with the game', () => {
      const w = setup();
      w.type('wz-note', 'A cold day.');
      expect(button(w, 'note')).toBeNull();
      fill(w);

      for (const step of [
        '2 · Captains',
        '3 · Draft',
        '4 · Statistics',
        '5 · Goal order',
        '6 · Story and tags',
      ]) {
        w.click(step);
        expect(button(w, 'note'), step).not.toBeNull();
        // The note holds text: a dot on its icon
        expect(
          button(w, 'note').querySelector('[data-dot]'),
          step,
        ).not.toBeNull();
        expect(w.el.querySelector('#wz-note'), step).toBeNull();
      }
      expect(menu(w, 'note').hidden).toBe(true);
      press(w, 'note');
      expect(menu(w, 'note').hidden).toBe(false);
      expect(menu(w, 'note').getAttribute('role')).toBe('dialog');
      expect(button(w, 'note').getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement?.id).toBe('wz-note-menu');
      w.type('wz-note-menu', 'A cold day, a late winner.');
      expect(w.store.game().staffNote).toBe('A cold day, a late winner.');
      expect(menu(w, 'note').textContent).toContain('26 / 20000');

      w.click('8 · Review');
      expect(button(w, 'note')).toBeNull();
      w.click('1 · Game');
      expect(
        (w.el.querySelector('#wz-note') as HTMLTextAreaElement).value,
      ).toBe('A cold day, a late winner.');
    });

    it('one menu at a time; its button, × and Escape close it and give the focus back', () => {
      const w = setup();
      fill(w);
      w.click('3 · Draft');
      press(w, 'note');
      press(w, 'todos');
      expect(menu(w, 'note').hidden).toBe(true);
      expect(menu(w, 'todos').hidden).toBe(false);
      expect(document.activeElement?.id).toBe('wz-todo-new');

      press(w, 'todos');
      expect(menu(w, 'todos').hidden).toBe(true);

      press(w, 'note');
      (menu(w, 'note').querySelector('.close') as HTMLButtonElement).click();
      w.fixture.detectChanges();
      expect(menu(w, 'note').hidden).toBe(true);
      expect(document.activeElement).toBe(button(w, 'note'));

      press(w, 'note');
      menu(w, 'note').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      w.fixture.detectChanges();
      expect(menu(w, 'note').hidden).toBe(true);
      expect(document.activeElement).toBe(button(w, 'note'));
    });

    it('a click on the page leaves the menu open; a step without the menu closes it', () => {
      const w = setup();
      fill(w);
      w.click('3 · Draft');
      press(w, 'note');
      w.click('4 · Statistics');
      expect(menu(w, 'note').hidden).toBe(false);
      w.click('8 · Review');
      expect(menu(w, 'note')).toBeNull();
    });

    it('the old floating panels and their dock are gone', () => {
      const w = setup();
      w.click('2 · Captains');
      expect(
        w.el.querySelector('sfl-wizard-dock, sfl-wizard-float'),
      ).toBeNull();
      expect(w.el.querySelector('[role="complementary"]')).toBeNull();
    });
  });

  it('marks a week without a game as skipped and back (S10.81)', () => {
    const w = setup();
    const box = () => w.el.querySelector('#wz-skipped') as HTMLInputElement;
    box().click();
    w.fixture.detectChanges();
    expect(w.store.game().status).toBe('skipped');
    box().click();
    w.fixture.detectChanges();
    expect(w.store.game().status).toBe('new');
  });

  it('takes the game number and the season from the date, only Saturdays can be pressed (S10.82)', () => {
    const w = setup();
    w.saturday('2027-01-02'); // the 5th Saturday of S26/27, the working season
    expect(w.store.game()).toMatchObject({ season: 2027, number: 5 });
    expect(w.el.querySelector('#wz-number')?.textContent).toContain('5');
    expect(w.el.querySelectorAll('.day:not(.sat)').length).toBeGreaterThan(0);
    expect(
      [...w.el.querySelectorAll<HTMLButtonElement>('.day:not(.sat)')].every(
        b => b.disabled,
      ),
    ).toBe(true);
  });

  describe('a new game opened on a Saturday (S10.82)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 26, 9, 30));
    });
    afterEach(() => vi.useRealTimers());

    it('is the game of today, with its season and number', () => {
      const w = setup();
      expect(w.store.game()).toMatchObject({
        season: 2027,
        number: 4,
        playedAt: new Date(2026, 11, 26, 12),
      });
    });

    it('is the game of the day asked in the address', () => {
      const w = setup('none', {}, [], { date: '2027-01-02' });
      expect(w.store.game()).toMatchObject({ season: 2027, number: 5 });
    });
  });

  it('a Saturday of December belongs to the next season: game 1 (S10.82)', () => {
    const w = setup();
    w.saturday('2026-12-05');
    expect(w.store.game()).toMatchObject({ season: 2027, number: 1 });
  });

  it('the season is not on the step: the menu holds it, and the calendar keeps to it (S10.103)', () => {
    const w = setup();
    expect(w.el.querySelector('#wz-season')).toBeNull();
    expect(w.el.querySelector('sfl-season-list')).toBeNull();

    // December 2026 is the first month of S26/27: no way back to S25/26
    w.saturday('2026-12-05');
    const back = w.el.querySelector(
      'button[aria-label="Previous month"]',
    ) as HTMLButtonElement;
    expect(back.disabled).toBe(true);
  });

  it('another season chosen in the menu leaves the new game for the games of that season (S10.128)', () => {
    const w = setup();
    const season = w.store.game().season;
    TestBed.inject(SeasonStore).select(2020);
    TestBed.tick();
    w.fixture.detectChanges();

    expect(w.navigate).toHaveBeenCalledWith(['/admin/games']);
    expect(w.store.game().season).toBe(season);
  });

  it('a saved game of another season does not leave the wizard when it opens (S10.128)', () => {
    const w = setup('held', { season: '2026', number: '3' }, [complete]);
    expect(w.navigate).not.toHaveBeenCalledWith(['/admin/games']);
  });

  it('a link outside sport.kornatovsky.lv or without https is shown as a problem and blocks the save', () => {
    const w = setup();
    w.type('wz-link', 'http://sport.kornatovsky.lv/game-50/');
    const input = w.el.querySelector('#wz-link') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(w.el.querySelector('#wz-link-error')?.textContent).toContain(
      'https://',
    );
    w.type('wz-link', 'https://sport.kornatovsky.lv/game-50/');
    expect(w.el.querySelector('#wz-link-error')).toBeNull();
  });

  it('marks each step: a check when done, an exclamation on a problem, nothing before (S10.67)', () => {
    const w = setup();
    const mark = (n: number) =>
      w.el
        .querySelectorAll('ol[aria-label="Steps"] li')
        .item(n)
        // The number of what is left on the step (S10.157) is another mark
        .querySelector('[data-mark]:not([data-mark="todo"])')
        ?.getAttribute('data-mark') ?? 'none';
    // The game opens on a Saturday: the first step is done, the others are not
    expect([0, 1, 2, 3, 4, 5].map(mark)).toEqual([
      'ok',
      'none',
      'none',
      'none',
      'none',
      'none',
    ]);
    w.type('wz-link', 'https://example.com');
    expect(mark(0)).toBe('error');
    w.type('wz-link', '');
    draft(w);
    expect(mark(1)).toBe('ok');
    expect(mark(2)).toBe('ok');
  });

  it('the steps go in order: a step opens when the steps before it are done', () => {
    const w = setup();
    const open = () =>
      [
        ...w.el.querySelectorAll<HTMLButtonElement>(
          'ol[aria-label="Steps"] button',
        ),
      ].map(b => !b.disabled);
    const next = () =>
      [...w.el.querySelectorAll<HTMLButtonElement>('button')].find(b =>
        b.textContent?.includes('Next:'),
      )!;
    expect(open()).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);

    w.click('2 · Captains');
    expect(next().getAttribute('aria-disabled')).toBe('true');
    expect(w.el.querySelector('[data-waits]')?.textContent).toContain(
      'Finish the step 2 · Captains first',
    );
    w.pick('wz-cap-t1', 'a');
    expect(open()[2]).toBe(false);
    w.pick('wz-cap-t2', 'c');
    expect(open()).toEqual([
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(w.el.querySelector('[data-waits]')).toBeNull();

    fill(w);
    expect(open()).toEqual([true, true, true, true, true, true, true, true]);
  });

  describe('a move between the steps saves the game (S10.126)', () => {
    it('a changed saved game is saved at once on a move, an unchanged one is not', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      w.click('2 · Captains');
      expect(w.games.update).not.toHaveBeenCalled();

      w.click('1 · Game');
      w.type('wz-note', 'A cold day.');
      w.click('Next:');
      expect(w.games.update).toHaveBeenCalledTimes(1);
      expect(w.games.update.mock.calls[0][1]).toMatchObject({
        staffNote: 'A cold day.',
      });
      expect(
        w.el.querySelector('[aria-current="step"]')?.textContent,
      ).toContain('2 · Captains');
    });

    it('a game held by another is not saved on a move', () => {
      const w = setup('busy', { season: '2026', number: '3' }, [complete]);
      w.store.updateGameFields({ staffNote: 'x' });
      w.click('2 · Captains');
      expect(w.games.update).not.toHaveBeenCalled();
    });

    it('a new game is created on a move once it can be saved, and opens on that step', () => {
      const w = setup();
      w.click('2 · Captains');
      // No captains yet: the form has errors, the move goes on without a save
      expect(w.games.create).not.toHaveBeenCalled();

      fill(w);
      w.games.create.mockClear();
      w.navigate.mockClear();
      w.click('4 · Statistics');
      expect(w.games.create).toHaveBeenCalledTimes(1);
      expect(w.navigate).toHaveBeenCalledWith(['admin', 'wizard', 2026, 3], {
        queryParams: { step: 3 },
      });
    });

    it('`?step=3` opens a loaded game on that step; a step that does not exist is ignored', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete], {
        step: '3',
      });
      expect(
        w.el.querySelector('[aria-current="step"]')?.textContent,
      ).toContain('4 · Statistics');
      const fresh = setup('held', { season: '2026', number: '3' }, [complete], {
        step: '9',
      });
      expect(
        fresh.el.querySelector('[aria-current="step"]')?.textContent,
      ).toContain('1 · Game');
    });
  });

  describe('the toolbar of the step (S10.123)', () => {
    const bar = (w: ReturnType<typeof setup>) =>
      w.el.querySelector(
        '[role="toolbar"][aria-label="Step actions"]',
      ) as HTMLElement;
    const acts = (w: ReturnType<typeof setup>) =>
      [...bar(w).querySelectorAll('button[data-action]')].map(b =>
        b.getAttribute('data-action'),
      );

    it('holds Back, the actions of the step and Next as icons', () => {
      const w = setup();
      expect(bar(w).getAttribute('aria-label')).toBe('Step actions');
      expect(acts(w)).toEqual(['back', 'next']);
      w.click('2 · Captains');
      expect(acts(w)).toEqual([
        'back',
        'swap-captains',
        'swap-colours',
        'next',
      ]);
      // The big buttons left the step
      const card = w.el.querySelector('sfl-wizard-captains-step')!;
      expect(
        [...card.querySelectorAll('button')].some(b =>
          b.textContent?.includes('Swap'),
        ),
      ).toBe(false);
    });

    it('each icon is named and described by a hint shown on focus; Escape hides it', () => {
      const w = setup();
      const next = bar(w).querySelector(
        '[data-action="next"]',
      ) as HTMLButtonElement;
      expect(next.textContent?.trim()).toBe('Next: Captains');
      const tip = w.el.querySelector(
        '#' + next.getAttribute('aria-describedby'),
      ) as HTMLElement;
      expect(tip.getAttribute('role')).toBe('tooltip');
      expect(tip.hidden).toBe(true);

      next.dispatchEvent(new FocusEvent('focus'));
      w.fixture.detectChanges();
      expect(tip.hidden).toBe(false);
      expect(tip.textContent).toContain('Goes on to the step 2 · Captains');

      next.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      w.fixture.detectChanges();
      expect(tip.hidden).toBe(true);
    });

    it('a closed Next stays in the Tab order and does nothing', () => {
      const w = setup();
      w.click('2 · Captains');
      const next = bar(w).querySelector(
        '[data-action="next"]',
      ) as HTMLButtonElement;
      expect(next.disabled).toBe(false);
      expect(next.getAttribute('aria-disabled')).toBe('true');
      next.click();
      w.fixture.detectChanges();
      expect(
        w.el.querySelector('[aria-current="step"]')?.textContent,
      ).toContain('2 · Captains');
    });
  });

  it('a skipped week closes the steps 2 to 7; Next goes to the review', () => {
    const w = setup();
    (w.el.querySelector('#wz-skipped') as HTMLInputElement).click();
    w.fixture.detectChanges();
    const open = [
      ...w.el.querySelectorAll<HTMLButtonElement>(
        'ol[aria-label="Steps"] button',
      ),
    ].map(b => !b.disabled);
    expect(open).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);

    w.click('Next: Review');
    expect(w.el.querySelector('sfl-wizard-review-step')).not.toBeNull();
  });

  it('the skipped week is a big switch that says what it does (S10.81)', () => {
    const w = setup();
    const box = w.el.querySelector('#wz-skipped') as HTMLInputElement;
    expect(box.closest('label')?.classList).toContain('g-skip');
    box.click();
    w.fixture.detectChanges();
    expect(box.closest('label')?.textContent).toContain('outside every rating');
  });

  it('the select of a captain comes first, the thin "No captain yet" line under it', () => {
    const w = setup();
    w.click('2 · Captains');
    const team = w.el.querySelector('.wz-team')!;
    const select = team.querySelector('sfl-select')!;
    const empty = team.querySelector('.wz-captain.empty')!;
    expect(empty.textContent?.trim()).toBe('No captain yet');
    expect(
      select.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('the select of a captain shows his numbers, each behind the icon of its metric (S10.127)', () => {
    const w = setup();
    w.click('2 · Captains');
    const input = w.el.querySelector(
      'input[aria-label="Captain · Yellow"]',
    ) as HTMLInputElement;
    input.dispatchEvent(new Event('focus'));
    w.fixture.detectChanges();
    const option = [...w.el.querySelectorAll('[role="option"]')].find(o =>
      o.textContent?.includes('P-a'),
    )!;
    const chips = [...option.querySelectorAll('sfl-stat-chips [title]')].map(
      c => c.getAttribute('title'),
    );
    expect(chips).toContain('Points');
    expect(chips).toContain('Goals');
    expect(chips).toContain('Balance');
  });

  it('the select of a captain has the chips "Active" and "Recent captain" (S10.83)', () => {
    const w = setup();
    w.click('2 · Captains');
    const input = w.el.querySelector(
      'input[aria-label="Captain · Yellow"]',
    ) as HTMLInputElement;
    input.dispatchEvent(new Event('focus'));
    w.fixture.detectChanges();
    const chips = [
      ...w.el.querySelectorAll('sfl-filter-chips [aria-pressed]'),
    ].map(b => b.textContent?.trim());
    expect(chips).toEqual(['Active', 'Recent captain']);
  });

  it('a game before S26/27 shows no positions anywhere and needs none (S10.127)', () => {
    const w = setup();
    draft(w);
    beforeMedals(w);
    // The draft: no tile in the pool, none in the squads, no filter by position
    expect(w.el.querySelector('.wz-pool-list sfl-position-badge')).toBeNull();
    expect(w.el.querySelector('.wz-picks sfl-position-badge')).toBeNull();
    expect(w.el.querySelector('.wz-pool sfl-position-select')).toBeNull();
    // The statistics: no column of the position, nobody misses one
    w.click('4 · Statistics');
    expect(w.el.querySelector('table.wz-stats sfl-position-select')).toBeNull();
    expect(w.el.querySelector('table.wz-stats [title="Position"]')).toBeNull();
    expect(w.el.querySelector('table.wz-stats .wz-bad')).toBeNull();
    const state = w.fixture.debugElement.injector.get(WizardState);
    expect(state.checks().map(c => c.text)).not.toContain(
      'Every player has a position',
    );
  });

  it('the pool and the picks of the draft show the tile of the position (S10.28)', () => {
    const w = setup();
    captains(w);
    w.click('3 · Draft');
    const code = (box: string) =>
      w.el.querySelector(`${box} sfl-position-tile`)?.getAttribute('data-code');
    expect(code('.wz-pool-list')).toBe('DEF');
    w.click('Add P-b to Team P-a');
    expect(code('.wz-picks')).toBe('DEF');
  });

  it('a player without a position has the error on the picker of each half, until it is chosen (S10.28)', () => {
    const w = setup();
    draft(w);
    w.click('4 · Statistics');
    const invalid = (half: string) =>
      w.el
        .querySelector(
          `button[aria-label^="Position of P-d in the ${half} half"]`,
        )!
        .getAttribute('aria-invalid');
    expect([invalid('1st'), invalid('2nd')]).toEqual(['true', 'true']);
    // b has the position he prefers
    expect(
      w.el
        .querySelector('button[aria-label^="Position of P-b in the 1st half"]')!
        .getAttribute('aria-invalid'),
    ).toBeNull();
    expect(w.state.checks().find(c => c.id === 'positions')).toMatchObject({
      state: 'pending',
      hint: expect.stringContaining('without one'),
    });

    const row = w.store.statisticsEntities().find(r => r.playerId === 'd')!;
    w.state.changeHalf(row, 1, 'MID' as never, null);
    w.fixture.detectChanges();
    expect([invalid('1st'), invalid('2nd')]).toEqual([null, null]);
  });

  it('the actions of a squad row are icons of the kit with a tooltip (S10.127)', () => {
    const w = setup();
    draft(w);
    const remove = w.el.querySelector(
      'button[aria-label="Remove P-b from Team P-a"]',
    ) as HTMLButtonElement;
    expect(remove.classList).toContain('wz-act');
    expect(remove.title).toBe('Remove from Team P-a');
    expect(remove.querySelector('sfl-icon')).not.toBeNull();
    expect(remove.textContent?.trim()).toBe('');
  });

  it('a chosen captain shows his record as captain: wins, draws, losses', () => {
    const w = setup();
    captains(w);
    const bmw = w.el.querySelector('[data-captain="t1"]')!;
    expect(bmw.textContent).toContain('P-a');
    expect(bmw.textContent).toContain('3 games as captain');
    expect(bmw.textContent).toMatch(/2\s*W\s*·\s*1\s*D\s*·\s*0\s*L/);
  });

  it('the captains duel is not in the wizard: it moves to the game page (S10.146, S10.149)', () => {
    const w = setup();
    captains(w);
    expect(w.el.querySelector('#wz-duel')).toBeNull();
    fill(w);
    w.click('8 · Review');
    expect(w.el.querySelector('#wz-duel')).toBeNull();
  });

  describe('the header and the defaults', () => {
    it('shows the breadcrumbs and the summary bar with the score', () => {
      const w = setup();
      const crumbs = w.el.querySelector('nav[aria-label="Breadcrumb"]')!;
      expect(crumbs.textContent).toMatch(/Dashboard\s*Games\s*New game/);
      draft(w);
      w.click('4 · Statistics');
      w.click('Add one goal for P-a');
      const bar = w.el.querySelector('sfl-wizard-summary-bar')!;
      expect(bar.textContent).toContain('1 : 0');
      // A header weighs 2 in the score (GLOSSARY: score)
      w.click('Add one header for P-b');
      expect(bar.textContent).toContain('3 : 0');
      expect(bar.textContent).toMatch(/Team P-a[\s\S]*2\s*players/);
    });

    it('the score and the steps are one block pinned on top, under the title', () => {
      const w = setup();
      const top = w.el.querySelector('.wz-top[data-sticky]')!;
      expect(top.querySelector('sfl-wizard-summary-bar')).toBeTruthy();
      expect(top.querySelector('ol[aria-label="Steps"]')).toBeTruthy();
      // Season, day and game are repeated there: the title scrolls away
      const where = top.querySelector('[data-where]')!;
      const { season, number } = w.store.game();
      expect(where.textContent?.replace(/\s+/g, ' ').trim()).toMatch(
        new RegExp(
          `^Season ${seasonLabel(season!)} · Sat \\d{1,2} \\w+ \\d{4} · Game ${number}$`,
        ),
      );
      const head = w.el.querySelector('sfl-page-head')!;
      expect(
        head.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('opens a new game on the Saturday given in the address (S10.81)', () => {
      const w = setup('none', {}, [stored], { date: '2026-01-10' });
      expect(w.store.game()).toMatchObject({ season: 2026, number: 6 });
      // Not a Saturday: the usual default
      const v = setup('none', {}, [stored], { date: '2026-01-11' });
      expect(v.store.game().number).not.toBe(6);
    });

    it('a Saturday with a saved game is crossed out in the calendar of a new game', () => {
      const w = setup('none', {}, [stored], { date: '2026-11-14' });
      expect(w.store.game().number).toBe(50);
      const day = (d: string) =>
        [...w.el.querySelectorAll<HTMLButtonElement>('.day.sat')].find(
          b => b.firstChild?.textContent?.trim() === d,
        )!;
      expect(day('21').disabled).toBe(true);
      expect(day('21').getAttribute('aria-label')).toContain('already saved');
      expect(day('28').disabled).toBe(false);
      expect(w.el.querySelector('[data-taken-day]')).toBeNull();
    });

    it('a new game that opens on a taken Saturday says so and is not saved', () => {
      const w = setup('none', {}, [stored], { date: '2026-11-21' });
      const alert = w.el.querySelector('[data-taken-day]');
      expect(alert?.textContent).toContain('Game 3 of S25/26 is already saved');
      expect(
        w.el.querySelector('[data-taken-day] a')?.getAttribute('href'),
      ).toBe('/admin/wizard/2026/3');
      expect(w.fixture.debugElement.injector.get(WizardState).canSave()).toBe(
        false,
      );
    });

    it('a new game does not open on a taken Saturday: the default moves to the next free one', () => {
      // A game is saved on the default day (the last Saturday up to today) and on the one after
      const first = defaultGameDay(new Date(), null);
      const at = (d: Date) =>
        new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
      const next = new Date(first.getTime() + 7 * 86_400_000);
      const w = setup('none', {}, [
        { ...stored, id: 'x1', playedAt: at(first) },
        { ...stored, id: 'x2', playedAt: at(next) },
      ]);
      const free = new Date(next.getTime() + 7 * 86_400_000);
      expect(w.store.game()).toMatchObject({
        season: seasonOf(free),
        number: gameWeek(free),
      });
      expect(w.el.querySelector('[data-taken-day]')).toBeNull();
    });

    it('a Saturday of an older season is checked against the games of that season', () => {
      const old = {
        ...stored,
        id: 'old',
        season: 2015,
        number: 2,
        playedAt: new Date(2014, 11, 13, 12),
      };
      const w = setup('none', {}, [old], { date: '2014-12-20' });
      expect(w.games.find).toHaveBeenCalledWith({ season: 2015 });
      const day = [
        ...w.el.querySelectorAll<HTMLButtonElement>('.day.sat'),
      ].find(b => b.firstChild?.textContent?.trim() === '13')!;
      expect(day.disabled).toBe(true);
    });

    it('the saved game keeps its own Saturday free', () => {
      const w = setup('none', { season: '2026', number: '51' }, [
        { ...stored, number: 51 },
      ]);
      expect(w.el.querySelector('[data-taken-day]')).toBeNull();
    });

    it('opens a new game in the working season kept by the menu (S10.103)', () => {
      localStorage.setItem(
        WORKING_SEASON_KEY,
        JSON.stringify({ season: 2015, chosenIn: 2027 }),
      );
      const w = setup();
      expect(w.store.game()).toMatchObject({ season: 2015, number: 1 });
    });

    it('a full working season keeps a new game in it: the default does not move to the next season', () => {
      localStorage.setItem(
        WORKING_SEASON_KEY,
        JSON.stringify({ season: 2015, chosenIn: 2027 }),
      );
      const full = saturdaysOfSeason(2015).map((d, i) => ({
        ...stored,
        id: `full${i}`,
        season: 2015,
        number: i + 1,
        playedAt: new Date(
          d.getUTCFullYear(),
          d.getUTCMonth(),
          d.getUTCDate(),
          12,
        ),
      }));
      const w = setup('none', {}, full);
      expect(w.store.game()).toMatchObject({ season: 2015, number: 1 });
      expect(w.el.querySelector('[data-taken-day]')).not.toBeNull();
    });

    it('a saved game of another season makes its season the working one (S10.103)', () => {
      setup('held', { season: '2026', number: '3' }, [complete]);
      expect(TestBed.inject(SeasonStore).season()).toBe(2026);
    });

    it('a drafted player gets the position he prefers', () => {
      const w = setup();
      draft(w);
      const pos = (id: string) =>
        w.store.statisticsEntities().find(r => r.playerId === id)?.position;
      expect(pos('b')).toBe('DEF');
      expect(pos('d')).toBeNull();
    });
  });

  describe('the draft', () => {
    const search = (w: ReturnType<typeof setup>, value: string) => {
      const input = w.el.querySelector('#wz-search') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      w.fixture.detectChanges();
      return input;
    };
    const names = (w: ReturnType<typeof setup>) =>
      [...w.el.querySelectorAll('[aria-label="Players to pick"] li b')].map(b =>
        b.textContent!.trim(),
      );

    it('searches by name, nickname or number and resets the search after a pick', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      search(w, 'P-d');
      expect(names(w)).toEqual(['P-d']);
      search(w, '2');
      expect(names(w)).toEqual(['P-b']);
      w.click('Add P-b to Team P-a');
      expect((w.el.querySelector('#wz-search') as HTMLInputElement).value).toBe(
        '',
      );
      expect(names(w)).toEqual(['P-d']);
    });

    it('a pick moves within its column by the arrow keys; the first draft picks 1, 3…; the captain stays first (S10.139)', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      w.click('Add P-b to Team P-a');
      w.click('Add P-d to Team P-a');
      const column = () =>
        w.el.querySelector('[aria-labelledby="wz-squad-t1"] .wz-picks')!;
      const picks = () =>
        [...column().querySelectorAll('button.wz-order')].map(
          b => b.getAttribute('aria-label')!.split('.')[0],
        );
      expect(picks()).toEqual(['Pick 1: P-b', 'Pick 3: P-d']);
      const handle = column().querySelector<HTMLButtonElement>(
        'button[aria-label^="Pick 3"]',
      )!;
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      w.fixture.detectChanges();
      expect(picks()).toEqual(['Pick 1: P-d', 'Pick 3: P-b']);
      // The captain is not a handle: nobody goes above him
      column()
        .querySelector<HTMLButtonElement>('button[aria-label^="Pick 1"]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      w.fixture.detectChanges();
      expect(picks()).toEqual(['Pick 1: P-d', 'Pick 3: P-b']);
      expect(
        w.store
          .getStatististicsDTOs()
          .filter(r => r.teamId === 't1')
          .map(r => r.playerId),
      ).toEqual(['a', 'd', 'b']);
    });

    /** A cell of the position picker of the panel; it opens when closed. */
    const position = (w: ReturnType<typeof setup>, code: string) => {
      const trigger = w.el.querySelector<HTMLButtonElement>(
        '.wz-filters sfl-position-select button.trigger',
      )!;
      if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
      w.fixture.detectChanges();
      return document.querySelector<HTMLElement>(
        `[role="gridcell"][data-code="${code}"]`,
      )!;
    };
    const pickPosition = (w: ReturnType<typeof setup>, code: string) => {
      position(w, code).click();
      w.fixture.detectChanges();
    };

    it('narrows by the preferred positions; a pick clears the search and keeps the positions (S10.113)', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      w.click('Filters');
      pickPosition(w, 'DEF:');
      expect(names(w)).toEqual(['P-b']);
      expect(w.el.textContent).toContain('Reset filters');
      w.click('Add P-b to Team P-c');
      expect(names(w)).toEqual([]);
      w.click('Reset filters');
      expect(names(w)).toEqual(['P-d']);
    });

    it('the filter is the position picker of the statistics, for several positions at once (S10.84)', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      w.click('Filters');
      pickPosition(w, 'DEF:');
      expect(names(w)).toEqual(['P-b']);
      pickPosition(w, '');
      expect(names(w)).toEqual(['P-b', 'P-d']);
      // Nobody of the free players is a midfielder: the count says so
      expect(position(w, 'MID:').getAttribute('aria-disabled')).toBe('true');
      pickPosition(w, 'DEF:');
      expect(names(w)).toEqual(['P-d']);
      const reset = () => w.el.querySelector<HTMLButtonElement>('.wz-reset')!;
      expect(reset().disabled).toBe(false);
      reset().click();
      w.fixture.detectChanges();
      expect(reset().disabled).toBe(true);
      expect(names(w)).toEqual(['P-b', 'P-d']);
    });

    it('keeps the filter and the order behind two icons next to the search (owner 2026-12-20)', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      const button = (label: string) =>
        w.el.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      expect(button('Filters')!.getAttribute('aria-expanded')).toBe('false');
      expect(w.el.querySelector('sfl-filter-chips')).toBeNull();
      w.click('Filters');
      expect(button('Filters')!.getAttribute('aria-expanded')).toBe('true');
      expect(button('Filters')!.classList).not.toContain('on');
      pickPosition(w, 'DEF:');
      w.click('Filters');
      expect(w.el.querySelector('sfl-filter-chips')).toBeNull();
      expect(button('Filters')!.classList).toContain('on');
      expect(names(w)).toEqual(['P-b']);

      expect(button('Sort by points')).not.toBeNull();
      w.click('Sort by points');
      expect(button('Sort by points')).toBeNull();
      expect(button('Sort by name')!.classList).toContain('on');
      w.click('Sort by name');
      expect(button('Sort by points')).not.toBeNull();
    });

    it('Enter adds the first player found to the team that picks next', () => {
      const w = setup();
      captains(w);
      w.click('3 · Draft');
      const input = search(w, 'P-d');
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      w.fixture.detectChanges();
      const d = w.store.statisticsEntities().find(r => r.playerId === 'd');
      expect(d?.teamId).toBe('t1');
      expect(w.el.textContent).toContain('Team P-c picks next');
    });
  });

  it('MVP is only by hand, any number; a leader by goals or assists is a hint (owner 2026-12-18)', () => {
    const w = setup();
    draft(w);
    beforeMedals(w);
    w.click('4 · Statistics');
    const box = (id: string) =>
      w.el.querySelector(`input[aria-label="MVP P-${id}"]`) as HTMLInputElement;
    const tick = (id: string) => {
      box(id).click();
      w.fixture.detectChanges();
    };
    const byHand = () =>
      w.store
        .statisticsEntities()
        .filter(r => r.isMVP)
        .map(r => r.playerId)
        .sort();

    tick('b');
    tick('d');
    expect(byHand()).toEqual(['b', 'd']);
    tick('d');
    expect(byHand()).toEqual(['b']);

    // a leads by goals: his box stays free and unticked, the title says he leads
    w.click('Add one goal for P-a');
    expect(box('a').checked).toBe(false);
    expect(box('a').disabled).toBe(false);
    expect(box('a').title).toContain('leader by goals');
    tick('a');
    expect(byHand()).toEqual(['a', 'b']);
    tick('b');
    expect(byHand()).toEqual(['a']);
  });

  it('a row is called by the shown name, the tooltip has the name, the nickname and the surname (S10.95)', () => {
    const w = setup();
    draft(w);
    beforeMedals(w);
    w.click('4 · Statistics');
    const nick = [...w.el.querySelectorAll('table.wz-stats .wz-nick')].find(
      e => e.textContent?.trim() === 'P-a',
    )!;
    expect(nick).toBeTruthy();
    nick
      .querySelector('sfl-person-name')!
      .dispatchEvent(new Event('pointerenter'));
    w.fixture.detectChanges();
    expect(
      nick
        .querySelector('[role="tooltip"]')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('Ivan «P-a» Petrov');
  });

  it('the statistics are split by team, the captain first, MVP is a box of the kit', () => {
    const w = setup();
    draft(w);
    beforeMedals(w);
    w.click('4 · Statistics');
    const bodies = w.el.querySelectorAll('table.wz-stats tbody');
    expect(bodies.length).toBe(2);
    expect(bodies[0].querySelector('.wz-team-row')?.textContent).toContain(
      'Team P-a',
    );
    expect(bodies[0].querySelector('tr:nth-child(2)')?.textContent).toContain(
      'P-a',
    );
    expect(
      w.el.querySelector('input[aria-label="MVP P-a"]')?.classList,
    ).toContain('k-box');
  });

  it('the review shows the final statistics read only', () => {
    const w = setup();
    fill(w);
    w.click('8 · Review');
    const table = w.el.querySelector(
      'table[aria-label="Final statistics of the players"]',
    )!;
    expect(table.textContent).toContain('P-a');
    // Only the hints of the metrics are buttons in the read-only table (S10.109)
    expect(table.querySelector('input')).toBeNull();
    expect(
      [...table.querySelectorAll('button')].every(b =>
        b.closest('sfl-metric-hint'),
      ),
    ).toBe(true);
    // The same table as on the statistics step, without the controls
    expect(table.closest('sfl-wizard-stats-table')).not.toBeNull();
    expect(w.el.querySelector('sfl-scoreboard')).not.toBeNull();
  });

  describe('the points of the review (S10.27)', () => {
    // a scores with the head after the assist of b: Team P-a wins 2:0
    const headGame = () => {
      const w = setup();
      fill(w);
      const row = (id: string) =>
        w.store.statisticsEntities().find(r => r.playerId === id)!;
      w.store.changePosition(row('b'), 'DEF' as never);
      w.store.changePosition(row('c'), 'FWD' as never);
      w.click('5 · Goal order');
      w.click('Live scorer');
      w.click('Add a goal');
      w.choose('Who scored?', 'P-a');
      w.click('Header');
      w.choose('Who passed?', 'P-b');
      w.click('Done with goal 1');
      w.click('8 · Review');
      return w;
    };
    const pointsOf = (w: ReturnType<typeof setup>, nick: string) =>
      [...w.el.querySelectorAll('table.wz-stats tbody tr')]
        .find(tr => tr.querySelector('.wz-nick')?.textContent?.trim() === nick)!
        .querySelector('[data-points] .wz-pts')!
        .textContent!.trim();
    const text = (w: ReturnType<typeof setup>, sel: string) =>
      [...w.el.querySelectorAll(sel)].map(e =>
        e.querySelector('.wz-pts')!.textContent!.trim(),
      );

    it('the review has no list of the goals: it is on the goal order step and the game page (S10.146)', () => {
      const w = headGame();
      expect(w.el.querySelector('.wz-goals')).toBeNull();
    });

    it('Ancient by default: the points of each player, of each team and of the game', () => {
      const w = headGame();
      expect(pointsOf(w, 'P-a')).toBe('2');
      expect(pointsOf(w, 'P-b')).toBe('2');
      expect(pointsOf(w, 'P-c')).toBe('0');
      expect(text(w, '[data-team-total]')).toEqual(['4', '0']);
      expect(text(w, '[data-game-total]')).toEqual(['4']);
    });

    it('Positional adds the bonus of the position for the result and is remembered', () => {
      const w = headGame();
      w.click('Positional');
      expect(TestBed.inject(RatingSystemStore).system()).toBe('Positional');
      expect(pointsOf(w, 'P-a')).toBe('4'); // MID won +2
      expect(pointsOf(w, 'P-b')).toBe('5'); // DEF won +3
      expect(pointsOf(w, 'P-c')).toBe('-1'); // FWD lost −1
      expect(pointsOf(w, 'P-d')).toBe('-2'); // MID lost −2
      expect(text(w, '[data-team-total]')).toEqual(['9', '-3']);
      expect(text(w, '[data-game-total]')).toEqual(['6']);
    });

    it('the statistics step has no points and no switch', () => {
      const w = headGame();
      w.click('4 · Statistics');
      expect(w.el.querySelector('[data-points], [data-game-total]')).toBeNull();
      expect(
        w.el.querySelector('sfl-segmented[label="Scoring system"]'),
      ).toBeNull();
    });
  });

  describe('the to-do list of the game (S10.99)', () => {
    const panel = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('[data-menu-panel="todos"]') as HTMLElement;
    const icon = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('[data-menu-button="todos"]') as HTMLButtonElement;
    const ask = (w: ReturnType<typeof setup>, text: string) => {
      const input = w.el.querySelector('#wz-todo-new') as HTMLInputElement;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.form!.dispatchEvent(new Event('submit'));
      w.fixture.detectChanges();
    };

    const savedGame = (
      over: Record<string, unknown> = {},
      roles = ['ADMIN'],
      lease: 'none' | 'held' = 'held',
    ) =>
      setup(
        lease,
        { season: '2026', number: '3' },
        [{ ...complete, createdBy: 'me', ...over }],
        {},
        roles,
      );
    const todo = (over: Record<string, unknown> = {}) => ({
      id: 'q1',
      kind: 'question',
      text: 'Who passed?',
      place: '',
      createdBy: 'ann',
      createdByName: 'Anna',
      createdAt: '2026-12-25T10:00:00.000Z',
      doneAt: null,
      replies: [],
      ...over,
    });
    const head = (w: ReturnType<typeof setup>, id: string) =>
      panel(w).querySelector(
        `[data-section="${id}"] .head`,
      ) as HTMLButtonElement;
    const row = (w: ReturnType<typeof setup>, id: string) =>
      panel(w).querySelector(`[data-todo="${id}"]`) as HTMLElement;
    const send = (
      w: ReturnType<typeof setup>,
      form: HTMLFormElement,
      text: string,
    ) => {
      form.querySelector('input')!.value = text;
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      w.fixture.detectChanges();
    };
    const why = (w: ReturnType<typeof setup>) =>
      w.el.querySelector('#wz-vote-why')!.textContent!.trim();

    it('a notification leads to its place: the review step, the questions, the edits (S10.159)', () => {
      const led = (query: Record<string, string>) =>
        setup(
          'held',
          { season: '2026', number: '3' },
          [{ ...complete, createdBy: 'me', todos: [todo()] }],
          query,
        );
      const edits = (w: ReturnType<typeof setup>) =>
        panel(w).querySelector('[data-reviewer-edits]') as HTMLDetailsElement;

      const asked = led({ check: 'questions' });
      expect(panel(asked).hidden).toBe(false);
      expect(head(asked, 'question').getAttribute('aria-expanded')).toBe(
        'true',
      );
      expect(edits(asked).open).toBe(false);
      // Closed by the person, it stays closed
      icon(asked).click();
      asked.fixture.detectChanges();
      expect(panel(asked).hidden).toBe(true);

      const changed = led({ step: 'review', check: 'edits' });
      expect(edits(changed).open).toBe(true);
      expect(
        changed.el.querySelector('[aria-current="step"]')?.textContent,
      ).toContain('Review');

      expect(panel(led({ check: 'nonsense' })).hidden).toBe(true);
    });

    it('is one menu of the toolbar on every step, review included (S10.124, S10.157)', () => {
      const w = savedGame();
      expect(panel(w).textContent).toContain('To check · all done');
      // Nothing open: a green frame (owner 2026-12-19)
      expect(panel(w).dataset['tone']).toBe('ok');
      expect(icon(w).dataset['tone']).toBe('ok');
      expect(icon(w).querySelector('.badge')).toBeNull();
      expect(w.el.querySelector('[data-menu-button="checks"]')).toBeNull();
      w.click('8 · Review');
      expect(icon(w)).not.toBeNull();
      expect(w.el.querySelector('[data-left]')?.textContent).toContain(
        'All done',
      );
    });

    it('three sections, closed at first, each says its open items in words', () => {
      const w = savedGame({ todos: [todo(), todo({ id: 'q2', doneAt: 'x' })] });
      for (const id of ['required', 'question', 'comment']) {
        expect(head(w, id).getAttribute('aria-expanded')).toBe('false');
        const body = head(w, id).getAttribute('aria-controls')!;
        expect((w.el.querySelector(`#${body}`) as HTMLElement).hidden).toBe(
          true,
        );
      }
      expect(head(w, 'question').textContent).toContain('1 open');
      expect(head(w, 'comment').textContent).toContain('all done');

      head(w, 'question').click();
      w.fixture.detectChanges();
      expect(head(w, 'question').getAttribute('aria-expanded')).toBe('true');
      expect(
        (w.el.querySelector('#wz-check-question') as HTMLElement).hidden,
      ).toBe(false);
    });

    it('a new game has its required items at once; a click opens the step', () => {
      const w = setup();
      const left = w.state.requiredLeft().map(c => c.id);
      expect(left).toEqual(expect.arrayContaining(['captains', 'mvp']));
      expect(icon(w).querySelector('.badge')?.textContent?.trim()).toBe(
        String(left.length),
      );
      // Empty is not a mistake: amber, not red
      expect(icon(w).dataset['tone']).toBe('open');
      const mvp = panel(w).querySelector('[data-publish-check="mvp"]')!;
      expect(mvp.querySelector('input')).toBeNull();

      w.click('Fix: One captain in each team');
      expect(w.el.querySelector('sfl-wizard-captains-step')).not.toBeNull();
    });

    it('an item of a step that is not open yet leads to the step before it', () => {
      const w = setup();
      w.click('Fix: Both teams have players');
      expect(w.el.querySelector('sfl-wizard-captains-step')).not.toBeNull();
    });

    it('from S26/27 a game without an MVP takes no vote; before it the MVP is optional', () => {
      const w = savedGame({ statistics: lineup });
      const mvp = () => w.state.checks().find(c => c.id === 'mvp')!;
      expect(mvp().optional).toBe(true);
      expect(w.state.confirmBlock()).toBeNull();

      w.store.updateGameFields({ season: 2027 });
      w.fixture.detectChanges();
      expect(mvp()).toMatchObject({ optional: false, state: 'pending' });
      expect(w.state.confirmBlock()).toContain('Still to check');
    });

    it('the wizard, the steps, Confirm and the list of the games count the same', () => {
      const todos = [
        todo({ step: 3 }),
        todo({ id: 'q2', kind: 'comment', step: 0 }),
      ];
      const saved = {
        ...complete,
        season: 2027,
        createdBy: 'me',
        statistics: lineup,
        todos,
      };
      const w = setup('held', { season: '2027', number: '3' }, [saved]);
      const counts = toCheckOf(w.store.game() as never);
      const ofList = toCheckOf(saved as never);
      expect(w.state.toCheck()).toEqual(ofList);
      expect(counts.questions + counts.comments).toBe(2);
      expect(ofList.required).toBeGreaterThan(0);
      const steps = w.state.steps.map((_, i) => w.state.leftOnStep(i));
      expect(steps.reduce((a, b) => a + b, 0)).toBe(ofList.total);
      expect(why(w)).toContain(toCheckText(ofList));
    });

    it('an item of a new game waits in the page, counted on its step and in the review', () => {
      const w = setup();
      fill(w);
      w.click('3 · Draft');
      const before = w.state.toCheck().total;
      ask(w, 'Is it Kaspars in BMW?');

      expect(w.games.addTodo).not.toHaveBeenCalled();
      expect(panel(w).getAttribute('aria-label')).toBe(
        `To check · ${before + 1} open`,
      );
      expect(panel(w).dataset['tone']).toBe('open');
      // The section of the new item opens, so it is seen
      expect(head(w, 'question').getAttribute('aria-expanded')).toBe('true');
      expect(panel(w).textContent).toContain('Is it Kaspars in BMW?');
      const step = [...w.el.querySelectorAll('.wz-steps button')].find(b =>
        b.textContent?.includes('3 · Draft'),
      )!;
      expect(step.querySelector('[data-mark="todo"]')?.textContent).toContain(
        '1',
      );

      w.click('8 · Review');
      const left = w.el.querySelector('[data-left]')!.textContent;
      expect(left).toContain('Is it Kaspars in BMW?');
      expect(left).toContain('The halves');
    });

    it('the item of another person has no checkbox: who closes it and a field to answer', () => {
      const w = savedGame({ todos: [todo()] }, ['EDITOR']);
      const item = row(w, 'q1');
      expect(item.querySelector('input[type="checkbox"]')).toBeNull();
      expect(item.textContent).toContain('closes: Anna');
      expect(item.textContent).not.toContain('with a reason');
      expect(why(w)).toBe('Still to check: 1 question. Closed by Anna');

      send(w, item.querySelector('form')!, 'By foot');
      expect(w.games.replyTodo).toHaveBeenCalledWith('g1', 'q1', {
        text: 'By foot',
      });
    });

    it('my item with an answer of another person is marked "answered"', () => {
      const w = savedGame({
        todos: [
          todo({
            createdBy: 'me',
            replies: [
              {
                id: 'r1',
                text: 'By head',
                createdBy: 'ann',
                createdByName: 'Anna',
                createdAt: 'x',
              },
            ],
          }),
        ],
      });
      expect(row(w, 'q1').textContent).toContain('By head');
      expect(row(w, 'q1').querySelector('.answered')).not.toBeNull();
      expect(why(w)).toContain('Closed by you');
    });

    it('the admin closes the item of another person only with a reason', () => {
      const w = savedGame({ todos: [todo()] });
      (
        row(w, 'q1').querySelector(
          'button[aria-label^="Close with a reason"]',
        ) as HTMLButtonElement
      ).click();
      w.fixture.detectChanges();
      const form = [...row(w, 'q1').querySelectorAll('form')].at(-1)!;
      send(w, form, '  ');
      expect(w.games.patchTodo).not.toHaveBeenCalled();
      send(w, form, 'He left');
      expect(w.games.patchTodo).toHaveBeenCalledWith('g1', 'q1', {
        done: true,
        reason: 'He left',
      });
    });

    it('a moderator without the right to edit reads the game, asks and votes; takes no lease', () => {
      const w = savedGame(
        {
          status: 'review',
          createdBy: 'ann',
          confirmations: [{ accountId: 'ann', name: 'Ann', at: 'x' }],
        },
        ['MODERATOR'],
        'none',
      );
      expect(w.lease.start).not.toHaveBeenCalled();
      expect(w.state.locked()).toBe(true);
      expect(w.state.saveStatus().state).toBe('readonly');
      expect(w.el.querySelector('[data-viewer]')).not.toBeNull();
      expect(w.el.querySelector('#wz-note')!.matches(':disabled')).toBe(true);
      expect(w.state.confirmBlock()).toBeNull();

      ask(w, 'Who passed?');
      expect(w.games.addTodo).toHaveBeenCalled();
      expect(
        row(w, 'x1').querySelector('input[type="checkbox"]'),
      ).not.toBeNull();
    });

    it('the items of a new game reach the server when it is created, before the wizard leaves (S10.125)', () => {
      const w = setup();
      fill(w);
      w.click('3 · Draft');
      ask(w, 'Is it Kaspars in BMW?');
      expect(w.games.addTodo).not.toHaveBeenCalled();
      // A move between the steps creates the game (S10.126)
      w.click('4 · Statistics');

      expect(w.games.addTodo).toHaveBeenCalledTimes(1);
      expect(w.games.addTodo).toHaveBeenCalledWith('g1', {
        kind: 'question',
        text: 'Is it Kaspars in BMW?',
        step: 2,
        place: 'Draft',
      });
      // The leave for the page of the created game is the last move to the wizard
      const leave = w.navigate.mock.calls
        .map(c => (c[0] as unknown[])[1] === 'wizard')
        .lastIndexOf(true);
      expect(w.games.addTodo.mock.invocationCallOrder[0]).toBeLessThan(
        w.navigate.mock.invocationCallOrder[leave],
      );
    });

    it('in a saved game an item is sent at once and closed by its checkbox', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      ask(w, 'Second goal: by head?');

      expect(w.games.addTodo).toHaveBeenCalledWith('g1', {
        kind: 'question',
        text: 'Second goal: by head?',
        step: 0,
        place: 'Game',
      });
      const box = panel(w).querySelector(
        'input[type="checkbox"][id^="wz-todo-x1"]',
      ) as HTMLInputElement;
      box.click();
      w.fixture.detectChanges();
      expect(w.games.patchTodo).toHaveBeenCalledWith('g1', 'x1', {
        done: true,
      });
      expect(panel(w).textContent).toContain('To check · all done');
    });

    const flag = (w: ReturnType<typeof setup>, about: string) =>
      w.el.querySelector(`[data-todo-flag="${about}"]`) as HTMLElement;
    const press = (w: ReturnType<typeof setup>, el: HTMLElement) => {
      el.click();
      w.fixture.detectChanges();
    };

    it('the flag of a player opens "To check" at his item (S10.100)', () => {
      const w = savedGame({
        todos: [todo({ id: 'q0' }), todo({ playerId: 'b', kind: 'comment' })],
      });
      for (const step of ['3 · Draft', '4 · Statistics', '8 · Review']) {
        w.click(step);
        expect(flag(w, 'b').getAttribute('aria-label')).toBe(
          '1 open item about P-b: show in To check',
        );
        expect(flag(w, 'a').getAttribute('aria-label')).toBe('Ask about P-a');
      }
      expect(panel(w).hidden).toBe(true);

      press(w, flag(w, 'b'));
      expect(panel(w).hidden).toBe(false);
      expect(head(w, 'comment').getAttribute('aria-expanded')).toBe('true');
      expect(head(w, 'question').getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(row(w, 'q1'));
    });

    it('the flag of a player without items asks about him; the item goes with the player', () => {
      const w = savedGame();
      w.click('4 · Statistics');
      press(w, flag(w, 'b'));
      expect(document.activeElement?.id).toBe('wz-todo-new');
      expect(panel(w).querySelector('[data-about]')!.textContent).toContain(
        'Statistics · P-b',
      );

      ask(w, 'A goalkeeper?');
      expect(w.games.addTodo).toHaveBeenCalledWith('g1', {
        kind: 'question',
        text: 'A goalkeeper?',
        step: 3,
        place: 'Statistics · P-b',
        playerId: 'b',
      });
      // The next item is about the step again
      expect(panel(w).querySelector('[data-about]')).toBeNull();
    });

    it('the choice of a player is dropped by its button and on another step', () => {
      const w = savedGame();
      w.click('4 · Statistics');
      press(w, flag(w, 'b'));
      w.click('Not about P-b');
      expect(panel(w).querySelector('[data-about]')).toBeNull();

      press(w, flag(w, 'b'));
      w.click('3 · Draft');
      expect(panel(w).querySelector('[data-about]')).toBeNull();
    });

    it('a goal of the order has its flag', () => {
      const w = savedGame({
        statistics: complete.statistics.map(l =>
          l.playerId === 'b' ? { ...l, goalsByFoot: 1 } : l,
        ),
        events: [
          { n: 1, kind: 'goal', teamId: 't1', authorId: 'b', assistIds: [] },
        ],
        todos: [todo({ goal: 1, step: 4 })],
      });
      w.click('5 · Goal order');
      press(w, flag(w, 'goal-1'));
      expect(head(w, 'question').getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement).toBe(row(w, 'q1'));
    });

    it('who may not change the game still uses the flags', () => {
      const w = savedGame(
        { status: 'review', createdBy: 'ann' },
        ['MODERATOR'],
        'none',
      );
      w.click('4 · Statistics');
      // A form control would be switched off by the lock of the step
      expect(flag(w, 'b').tagName).not.toBe('BUTTON');
      expect(flag(w, 'b').tabIndex).toBe(0);
      flag(w, 'b').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter' }),
      );
      w.fixture.detectChanges();
      expect(panel(w).hidden).toBe(false);
    });

    it('the author changes the words of his open item, nobody else has the button', () => {
      const w = savedGame({
        todos: [todo({ createdBy: 'me' }), todo({ id: 'q2' })],
      });
      const edit = (id: string) =>
        row(w, id).querySelector(
          'button[aria-label^="Edit"]',
        ) as HTMLButtonElement;
      expect(edit('q2')).toBeNull();
      icon(w).click();
      press(w, head(w, 'question'));

      press(w, edit('q1'));
      const field = () =>
        row(w, 'q1').querySelector(
          '[data-edit] textarea',
        ) as HTMLTextAreaElement;
      expect(field().value).toBe('Who passed?');
      expect(document.activeElement).toBe(field());
      // Escape leaves the words, not the whole menu
      field().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      w.fixture.detectChanges();
      expect(field()).toBeNull();
      expect(w.games.patchTodo).not.toHaveBeenCalled();

      press(w, edit('q1'));
      field().value = 'Who passed for #2?';
      field().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
      );
      w.fixture.detectChanges();
      expect(w.games.patchTodo).toHaveBeenCalledWith('g1', 'q1', {
        text: 'Who passed for #2?',
      });
    });
  });

  describe('MVP medals from the season S26/27 (S10.101)', () => {
    const season27 = {
      ...complete,
      season: 2027,
      statistics: lineup.map(l => ({ ...l, isMVP: false, mvpPlace: null })),
    };
    const select = (w: ReturnType<typeof setup>, nick: string) =>
      w.el.querySelector(
        `button[aria-label^="MVP medal of ${nick}:"]`,
      ) as HTMLButtonElement;
    /** Opens the MVP select of the player and picks the option. */
    const medal = (w: ReturnType<typeof setup>, nick: string, name: string) => {
      select(w, nick).click();
      w.fixture.detectChanges();
      (
        w.el.querySelector(`[role="option"][title="${name}"]`) as HTMLElement
      ).click();
      w.fixture.detectChanges();
    };
    const placeOf = (w: ReturnType<typeof setup>, id: string) =>
      w.store.statisticsEntities().find(r => r.playerId === id)?.mvpPlace;

    it('gives gold, silver and bronze by a select with medals; a medal moves to another player', () => {
      const w = setup('held', { season: '2027', number: '3' }, [season27]);
      w.click('4 · Statistics');
      expect(w.el.querySelector('input[aria-label="MVP P-a"]')).toBeNull();

      medal(w, 'P-a', 'Gold MVP');
      expect(placeOf(w, 'a')).toBe(1);
      expect(select(w, 'P-a').getAttribute('aria-label')).toBe(
        'MVP medal of P-a: Gold MVP',
      );
      expect(
        w.store.statisticsEntities().find(r => r.playerId === 'a')?.isMVP,
      ).toBe(true);

      medal(w, 'P-b', 'Gold MVP');
      medal(w, 'P-a', 'Bronze MVP');
      expect([placeOf(w, 'a'), placeOf(w, 'b')]).toEqual([3, 1]);

      // «No MVP» takes the medal back
      medal(w, 'P-a', 'No MVP');
      expect(placeOf(w, 'a')).toBeNull();
      expect(
        w.store.statisticsEntities().find(r => r.playerId === 'a')?.isMVP,
      ).toBe(false);
    });

    it('the checks list the medals, gold first', () => {
      const w = setup('held', { season: '2027', number: '3' }, [season27]);
      w.click('4 · Statistics');
      medal(w, 'P-a', 'Silver MVP');
      medal(w, 'P-c', 'Gold MVP');
      w.click('8 · Review');

      expect(
        w.el.querySelector('[data-publish-check="mvp"] small')!.textContent,
      ).toContain('2 · Gold P-c, Silver P-a');
    });

    it('an MVP saved without a medal in S26/27 is shown and taken back by «No MVP»', () => {
      const old = {
        ...season27,
        statistics: season27.statistics.map(l =>
          l.playerId === 'a' ? { ...l, isMVP: true } : l,
        ),
      };
      const w = setup('held', { season: '2027', number: '3' }, [old]);
      w.click('8 · Review');
      expect(
        w.el.querySelector('[data-publish-check="mvp"]')!.textContent,
      ).toContain('P-a: no medal yet');
      w.click('4 · Statistics');
      expect(select(w, 'P-a').getAttribute('aria-label')).toBe(
        'MVP medal of P-a: MVP without a medal',
      );
      medal(w, 'P-a', 'No MVP');
      expect(
        w.store.statisticsEntities().find(r => r.playerId === 'a')?.isMVP,
      ).toBe(false);
    });

    it('a game before S26/27 keeps the MVP tick', () => {
      const w = setup('held', { season: '2026', number: '3' }, [complete]);
      w.click('4 · Statistics');
      expect(w.el.querySelector('input[aria-label="MVP P-a"]')).not.toBeNull();
      expect(
        w.el.querySelector('button[aria-label^="MVP medal of"]'),
      ).toBeNull();
    });
  });

  describe('a friendly game (S10.228)', () => {
    const FRIENDLY = 'input[name="wz-kind"][value="friendly"]';
    const LEAGUE = 'input[name="wz-kind"][value="league"]';
    const kind = (w: ReturnType<typeof setup>, selector: string) => {
      w.el
        .querySelector<HTMLInputElement>(selector)!
        .dispatchEvent(new Event('change'));
      w.fixture.detectChanges();
    };
    const steps = (w: ReturnType<typeof setup>) =>
      [...w.el.querySelectorAll('.wz-steps li')]
        .filter(li => !(li as HTMLElement).hidden)
        .map(li => li.textContent!.replace(/\s+/g, ' ').trim());
    const day = (w: ReturnType<typeof setup>, date: string) => {
      [...w.el.querySelectorAll<HTMLButtonElement>('.day')]
        .find(
          b =>
            !b.classList.contains('blank') &&
            b.firstChild?.textContent?.trim() === date,
        )!
        .click();
      w.fixture.detectChanges();
    };
    const friendly = {
      ...complete,
      kind: 'friendly',
      season: 2027,
      number: 20261231,
      playedAt: new Date('2026-12-31'),
      createdBy: 'ann',
      version: 4,
      statistics: complete.statistics.map(l => ({
        ...l,
        position: undefined,
        mvpPlace: l.isMVP ? 1 : undefined,
      })),
    };
    const open = (over = {}) =>
      setup('held', { season: '2027', number: '20261231' }, [
        { ...friendly, ...over },
      ]);

    it('any day of the season but a Saturday can be picked, the day is the number', () => {
      const w = setup();
      kind(w, FRIENDLY);
      // It does not open on a Saturday, the day of a game of the league (S10.231)
      expect(w.store.game().playedAt?.getUTCDay()).not.toBe(6);
      day(w, '31');
      expect(w.store.game()).toMatchObject({
        kind: 'friendly',
        number: 20261231,
        season: 2027,
      });
      expect(w.el.textContent).not.toContain('Game 20261231');
      day(w, '26');
      expect(w.store.game().number).toBe(20261231);
      expect(w.el.querySelector('#wz-skipped')).toBeNull();
    });

    it('back to the league, a day that is not a Saturday is left', () => {
      const w = setup();
      kind(w, FRIENDLY);
      day(w, '31');
      kind(w, LEAGUE);
      expect(w.store.game().kind).not.toBe('friendly');
      expect(w.store.game().number).toBeLessThan(54);
      expect(w.el.querySelector('#wz-skipped')).not.toBeNull();
    });

    it('has no step of the goal order, and the numbers have no gap', () => {
      const w = open();
      const shown = steps(w);
      expect(shown.join()).not.toContain('Goal order');
      expect(shown.map(s => s.slice(0, 1))).toEqual(
        shown.map((_, i) => String(i + 1)),
      );
      w.click('4 · Statistics');
      expect(w.el.querySelector('[data-step-positions]')).toBeNull();
      w.click('Next');
      expect(w.state.steps[w.state.step()]).toBe('Story and tags');
      w.click('Back');
      expect(w.state.steps[w.state.step()]).toBe('Statistics');
    });

    it('the kind of a saved game does not change', () => {
      const w = open();
      expect(w.el.querySelector(FRIENDLY)!.matches(':disabled')).toBe(true);
      expect(w.el.querySelector('[data-kind]')!.textContent).toContain(
        'does not change',
      );
      kind(w, LEAGUE);
      expect(w.store.game().kind).toBe('friendly');
    });

    it('one person publishes it, not its creator only', () => {
      const w = open();
      const button = w.el.querySelector<HTMLButtonElement>('.wz-vote button')!;
      expect(button.textContent).toContain('Publish');
      expect(button.disabled).toBe(false);
      button.click();
      expect(w.games.confirm).toHaveBeenCalled();
    });

    it('a published one is corrected as a draft: no question, no lock, no revoke', () => {
      vi.useFakeTimers();
      const w = open({
        status: 'published',
        confirmations: [{ accountId: 'ann', name: 'Ann', at: 'x' }],
      });
      expect(w.dialog.open).not.toHaveBeenCalled();
      expect(w.el.querySelector('[data-published]')).toBeNull();
      w.click('4 · Statistics');
      expect(
        w.el.querySelector('fieldset.wz-lock')?.matches(':disabled') ?? false,
      ).toBe(false);
      try {
        w.store.updateGameFields({ kornatovskyNote: 'Snow' });
        w.fixture.detectChanges();
        vi.advanceTimersByTime(4100);
        w.fixture.detectChanges();
        expect(w.games.updateAdditions).not.toHaveBeenCalled();
        expect(w.games.update).toHaveBeenCalled();
        expect(w.games.update.mock.calls[0]).toContainEqual(
          expect.objectContaining({ kind: 'friendly', number: 20261231 }),
        );
      } finally {
        vi.useRealTimers();
      }
    });

    describe('the invited players (S10.229)', () => {
      const draft = (w: ReturnType<typeof setup>) => {
        w.click('3 · Draft');
        w.fixture.detectChanges();
      };
      const button = (w: ReturnType<typeof setup>, text: string) =>
        [...w.el.querySelectorAll('button')].find(
          b => b.textContent?.trim() === text,
        ) as HTMLButtonElement;
      const write = (
        w: ReturnType<typeof setup>,
        id: string,
        value: string,
      ) => {
        const input = w.el.querySelector(`#${id}`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        w.fixture.detectChanges();
      };
      const sent = (w: ReturnType<typeof setup>) => {
        // The server answers with what it was sent
        w.games.update.mockImplementation((_id, body) =>
          of({ ...friendly, ...(body as object) }),
        );
        w.store.updateGame();
        const call = w.games.update.mock.calls.at(-1)!;
        return call[1] as {
          invited: unknown[];
          fanIds: string[];
          statistics: { playerId: string }[];
        };
      };

      it('a person of the site: no player of the league is offered, the game gets him with his row', () => {
        const w = open({
          fanIds: ['u-zoe'],
          fans: [{ userId: 'u-zoe', name: 'Zoe K.', playerId: null }],
        });
        draft(w);
        const search = w.el.querySelector<HTMLInputElement>(
          'input[aria-label="Invite a player"]',
        )!;
        search.dispatchEvent(new Event('focus'));
        w.fixture.detectChanges();
        const options = [
          ...w.el.querySelectorAll<HTMLElement>('[role="option"]'),
        ];
        expect(options.map(o => o.textContent?.trim())).toEqual([
          'Anna Ozola',
          'Zoe Kalna',
        ]);
        options[1].click();
        w.fixture.detectChanges();
        // Offered in the pool with the mark, not in the game yet
        const line = [...w.el.querySelectorAll('.wz-pool-list li')].find(li =>
          li.textContent?.includes('Zoe Kalna'),
        )!;
        expect(line.textContent).toContain('Invited');
        expect(sent(w).invited).toEqual([]);

        line.querySelector<HTMLButtonElement>('.wz-pick')!.click();
        w.fixture.detectChanges();
        const body = sent(w);
        expect(body.invited).toEqual([{ id: 'uzoe', userId: 'u-zoe' }]);
        expect(body.statistics.map(s => s.playerId)).toContain('uzoe');
        // Who plays is no longer a fan
        expect(body.fanIds).toEqual([]);
        expect(w.state.fans()).toEqual([]);
        // A photo is marked with players of the league only
        expect(w.state.squadToMark().map(p => p.id)).not.toContain('uzoe');
      });

      it('a new person is written down once and may be the captain', () => {
        const w = open();
        w.click('2 · Captains');
        button(w, '+ New person').click();
        w.fixture.detectChanges();
        expect(button(w, 'Invite').disabled).toBe(true);
        write(w, 'wz-invited-name', ' Juris ');
        write(w, 'wz-invited-surname', 'Ozols');
        button(w, 'Invite').click();
        w.fixture.detectChanges();
        expect(w.games.createFan).toHaveBeenCalledWith({
          name: 'Juris',
          surname: 'Ozols',
        });
        const team = w.state.teams()[0].id;
        expect(w.state.captainOptions(team).map(o => o.label)).toContain(
          'Juris Ozols',
        );
        w.state.setCaptain(team, 'unew');
        w.fixture.detectChanges();
        expect(w.state.teamName(team)).toBe('Team Juris Ozols');
        expect(sent(w).invited).toEqual([{ id: 'unew', userId: 'u-new' }]);
      });

      it('a saved one opens with his row, and leaves the game with it', () => {
        const row = { ...friendly.statistics[1], playerId: 'uzoe', id: 'z' };
        const w = open({
          statistics: [...friendly.statistics, row],
          invited: [
            { id: 'uzoe', userId: 'u-zoe', name: 'Zoe K.', playerId: null },
          ],
        });
        expect(w.state.rows().map(r => r.playerId)).toContain('uzoe');
        expect(w.state.nameOf('uzoe')).toBe('Zoe K.');
        const own = w.state.rows().find(r => r.playerId === 'uzoe')!;
        w.state.removeFromTeam(own);
        expect(sent(w).invited).toEqual([]);
      });

      it('the league invites nobody: he goes with the kind', () => {
        const w = setup();
        kind(w, FRIENDLY);
        w.state.loadFanOptions();
        w.state.invite('u-zoe');
        w.state.addToTeam('uzoe', w.state.teams()[0].id);
        expect(w.state.rows()).toHaveLength(1);
        kind(w, LEAGUE);
        expect(w.state.rows()).toHaveLength(0);
        expect(w.state.players().map(p => p.id)).not.toContain('uzoe');
      });
    });

    it('the look is an addition: a published game of the league takes it without a revoke (S10.230)', () => {
      const w = setup('held', { season: '2026', number: '3' }, [
        {
          ...complete,
          status: 'published',
          playedAt: new Date(complete.playedAt),
        },
      ]);
      w.state.go(0);
      w.fixture.detectChanges();
      const select = w.el.querySelector<HTMLSelectElement>('#wz-look')!;
      expect(select.value).toBe('plain');
      expect(select.disabled).toBe(false);
      select.value = 'new-year';
      select.dispatchEvent(new Event('change'));
      w.fixture.detectChanges();
      expect(w.store.additions()).toEqual({ look: 'new-year' });
      expect(w.store.hasConfirmedChanges()).toBe(false);
    });
  });
});
