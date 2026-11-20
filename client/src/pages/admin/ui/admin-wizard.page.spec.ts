import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { GameService } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { TeamsService } from '@entities/team';
import { GameLease, NewGameStore } from '@features/game-edit';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminWizardPageComponent } from './admin-wizard.page';

const teams = [
  { id: 't1', name: 'BMW' },
  { id: 't2', name: 'HONDA' },
];
const players = ['a', 'b', 'c', 'd'].map((id, i) => ({
  id,
  nickname: `P-${id}`,
  number: i + 1,
  isCaptain: false,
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
const withHistory = players.map(p =>
  p.id === 'a'
    ? { ...p, metadata: season(40) }
    : p.id === 'c'
      ? { ...p, metadata: season(4) }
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
  isTransfer: false,
  position: 'GK',
  goalsByLeg: 0,
  goalsByHead: 0,
  goalsByPenalty: 0,
  goalsByAuto: 0,
  passes: 0,
}));
const saved = { id: 'g1', number: 3, season: 2026, playedAt: '2026-11-21' };

const stored = { ...saved, status: 'draft', teams, statistics: lineup };

function setup(
  leaseState: 'none' | 'held' | 'busy' = 'none',
  params: Record<string, string> = {},
  history: unknown[] = [stored],
) {
  const games = {
    create: vi.fn<(game: unknown) => unknown>(() => of(saved)),
    update: vi.fn<(...args: unknown[]) => unknown>(() => of(stored)),
    find: vi.fn(() => of(history)),
  };
  const lease = {
    state: signal(leaseState),
    owner: signal<string | null>('Anna'),
    until: signal<Date | null>(null),
    start: vi.fn(),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TeamsService, useValue: { find: () => of(teams) } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap(params)),
          queryParamMap: of(convertToParamMap({})),
        },
      },
    ],
  });
  TestBed.overrideComponent(AdminWizardPageComponent, {
    set: {
      providers: [
        NewGameStore,
        { provide: GameService, useValue: games },
        { provide: PlayersService, useValue: { find: () => of(players) } },
        {
          provide: PlayersStatsStore,
          useValue: { playersEntities: signal(withHistory) },
        },
        { provide: GameLease, useValue: lease },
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
  const pick = (id: string, value: string) => {
    if (id.startsWith('wz-cap-')) {
      // The captain field is `sfl-select`: open the list and press the option
      const team = teams.find(t => `wz-cap-${t.id}` === id)!;
      const input = el.querySelector(
        `input[aria-label="Captain · ${team.name}"]`,
      ) as HTMLInputElement;
      input.dispatchEvent(new Event('focus'));
      fixture.detectChanges();
      const option = [...el.querySelectorAll('[role="option"]')].find(o =>
        o.textContent?.includes(`P-${value}`),
      ) as HTMLElement;
      option.click();
      fixture.detectChanges();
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
    const [y, m, d] = iso.split('-').map(Number);
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const want = `${months[m - 1]} ${y}`;
    for (let i = 0; i < 400; i++) {
      const title = el.querySelector('.title')!.textContent!.trim();
      if (title === want) break;
      const [tm, ty] = title.split(' ');
      const now = Number(ty) * 12 + months.indexOf(tm);
      const dir = now < y * 12 + m - 1 ? 'Next month' : 'Previous month';
      (
        el.querySelector(`button[aria-label="${dir}"]`) as HTMLButtonElement
      ).click();
      fixture.detectChanges();
    }
    const day = [...el.querySelectorAll<HTMLButtonElement>('.day.sat')].find(
      b => b.firstChild?.textContent?.trim() === String(d),
    )!;
    day.click();
    fixture.detectChanges();
  };
  return {
    fixture,
    el,
    store,
    games,
    lease,
    navigate,
    click,
    pick,
    type,
    saturday,
  };
}

/** Both teams drafted: a, b in BMW (a captain), c, d in HONDA (c captain). */
function draft(w: ReturnType<typeof setup>) {
  w.click('3 · Draft');
  for (const [p, t] of [
    ['b', 'BMW'],
    ['d', 'HONDA'],
  ]) {
    w.click(`Add P-${p} to ${t}`);
  }
  w.click('2 · Captains');
  w.pick('wz-cap-t1', 'a');
  w.pick('wz-cap-t2', 'c');
}

describe('AdminWizardPageComponent (S10.67)', () => {
  it('shows six steps and moves between them', () => {
    const w = setup();

    expect(w.el.querySelectorAll('ol[aria-label="Steps"] li').length).toBe(6);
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

  it('a goal added in the order sets the totals and the score', () => {
    const w = setup();
    draft(w);
    w.click('5 · Goal order');

    w.pick('wz-team', 't1');
    w.pick('wz-kind', 'head');
    w.pick('wz-author', 'a');
    w.pick('wz-pass-0', 'b');
    w.click('Add goal');

    const a = w.store.statisticsEntities().find(r => r.playerId === 'a')!;
    const b = w.store.statisticsEntities().find(r => r.playerId === 'b')!;
    expect(a.goalsByHead).toBe(1);
    expect(b.passes).toBe(1);
    expect(
      w.el.querySelector('ol[aria-label="Goals in order"]')?.textContent,
    ).toContain('1:0');
    expect(
      w.el.querySelector('[aria-label="Problems of the order"] li'),
    ).toBeNull();
  });

  it('moves and removes goals, the numbers follow', () => {
    const w = setup();
    draft(w);
    w.click('5 · Goal order');
    for (const [team, author] of [
      ['t1', 'a'],
      ['t2', 'c'],
    ]) {
      w.pick('wz-team', team);
      w.pick('wz-author', author);
      w.click('Add goal');
    }

    w.click('Move goal 2 up');
    expect(w.store.game().events!.map(e => e.authorId)).toEqual(['c', 'a']);
    expect(w.store.game().events!.map(e => e.n)).toEqual([1, 2]);

    w.click('Remove goal 1');
    expect(w.store.game().events).toHaveLength(1);
    expect(w.store.game().events![0]).toMatchObject({ n: 1, authorId: 'a' });
  });

  it('the review lists what is missing; the draft is saved when it is complete', () => {
    const w = setup();
    draft(w);
    w.click('6 · Review');
    const text = () => w.el.querySelector('[aria-label="Checks"]')!.textContent;

    expect(text()).toContain('✗ Every player has a position');
    expect(text()).toContain('✗ A game number and a season');
    const save = () =>
      [...w.el.querySelectorAll('button')].find(b =>
        b.textContent?.includes('Save draft'),
      ) as HTMLButtonElement;
    expect(save().disabled).toBe(true);

    w.click('1 · Game');
    w.saturday('2026-01-03');
    w.click('6 · Review');
    save().click();

    expect(w.games.create).toHaveBeenCalledTimes(1);
    expect(w.games.create.mock.calls[0][0]).toMatchObject({
      number: 5,
      season: 2026,
    });
    // The draft stays in the wizard
    expect(w.navigate).toHaveBeenCalledWith(['admin', 'wizard', 2026, 3]);
  });

  it('does not save while somebody else holds the lease, and tells who', () => {
    const w = setup('busy');
    w.click('6 · Review');

    expect(w.el.querySelector('[role="alert"]')?.textContent).toContain('Anna');
    const save = [...w.el.querySelectorAll('button')].find(b =>
      b.textContent?.includes('Save draft'),
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
  });

  it('the review shows the estimate, marked as an estimate, once both squads exist', () => {
    const w = setup();
    w.click('6 · Review');
    expect(w.el.querySelector('[aria-label="Win chance estimate"]')).toBeNull();

    draft(w);
    w.click('1 · Game');
    w.saturday('2026-01-03');
    w.click('6 · Review');

    const text = w.el.querySelector(
      '[aria-label="Win chance estimate"]',
    )!.textContent!;
    const [a, b] = [...text.matchAll(/(\d+)%/g)].map(m => Number(m[1]));
    expect(text).toContain('estimate');
    expect(a + b).toBe(100);
    // a (40 points) plays for BMW: stronger squad
    expect(a).toBeGreaterThan(b);
    expect(w.el.textContent).toContain('not a bet');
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
        w.click('1 · Game');
        w.saturday('2026-01-10');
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
    w.click('3 · Draft');
    expect(w.el.textContent).toContain('Available players · 3');
    expect(w.el.textContent).toContain('Show 1 rare players');
    const box = w.el.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    box.click();
    w.fixture.detectChanges();
    expect(w.el.textContent).toContain('Available players · 4');
  });

  it('the statistics step has a column of own goals that writes to the player (S10.85)', () => {
    const w = setup();
    draft(w);
    w.click('4 · Statistics');
    const input = w.el.querySelector(
      'input[aria-label="Own goals of P-b"]',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();
    input.value = '1';
    input.dispatchEvent(new Event('change'));
    w.fixture.detectChanges();
    const b = w.store.statisticsEntities().find(r => r.playerId === 'b')!;
    expect(b.goalsByAuto).toBe(1);
  });

  it('keeps the link and the story on the first step (S10.81, S10.39)', () => {
    const w = setup();
    w.type('wz-link', 'https://example.com/photos');
    w.type('wz-description', 'A cold day, a late winner.');
    const g = w.store.game();
    expect(g.link).toBe('https://example.com/photos');
    expect(g.description).toBe('A cold day, a late winner.');
    expect(w.el.textContent).toContain('26 / 5000');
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
    w.saturday('2026-01-03'); // the 5th Saturday after 1 Dec 2025
    expect(w.store.game()).toMatchObject({ season: 2026, number: 5 });
    expect(w.el.querySelector('#wz-number')?.textContent).toContain('5');
    expect(w.el.querySelectorAll('.day:not(.sat)').length).toBeGreaterThan(0);
    expect(
      [...w.el.querySelectorAll<HTMLButtonElement>('.day:not(.sat)')].every(
        b => b.disabled,
      ),
    ).toBe(true);
  });

  it('a Saturday of December belongs to the next season: game 1 (S10.82)', () => {
    const w = setup();
    w.saturday('2026-12-05');
    expect(w.store.game()).toMatchObject({ season: 2027, number: 1 });
  });

  it('lists the seasons from the latest down to S11 and jumps to the first Saturday of a chosen one (S10.82)', () => {
    const w = setup();
    const select = w.el.querySelector('#wz-season') as HTMLSelectElement;
    const labels = [...select.options].map(o => o.textContent!.trim());
    expect(labels.at(-1)).toBe('S11');
    expect(Number(labels[0].slice(1))).toBeGreaterThanOrEqual(26);
    w.pick('wz-season', '2020');
    expect(w.store.game()).toMatchObject({ season: 2020, number: 1 });
  });
});
