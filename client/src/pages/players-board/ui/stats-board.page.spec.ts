import { AuthService } from '@shared/auth/auth.service';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PlayersService } from '@entities/player';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { By } from '@angular/platform-browser';
import { RATING_SYSTEM_KEY } from '@shared/store/rating-system.store';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { MIN_LOADING_MS, PositionSelectComponent } from '@shared/ui/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEARCH_DELAY_MS, StatsBoardPageComponent } from './stats-board.page';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

const season = (points: number, games = 3, goals = 1) => ({
  totalGames: games,
  totalWonGames: 1,
  totalDraws: 1,
  totalLostGames: games - 2,
  totalGoals: goals,
  totalGoalsByFoot: goals,
  totalGoalsByHead: 0,
  totalGoalsByPenalty: 0,
  totalGoalsByOwn: 0,
  totalAssists: 0,
  totalMvp: 0,
  totalPlayedAsCaptain: 0,
  totalPlayedAsFirstDraft: 0,
  totalPlayedAsSecondDraft: 0,
  gamesIds: [],
  gamesResults: [1, 0, -1],
  gamesMaxWinStreak: 1,
  captainedGamesIds: [] as string[],
  ancientRatingSystem: { plusMinus: 1, lastResult: 0, totalPoints: points },
});

const player = (
  id: string,
  displayName: string,
  points: number,
  games = 3,
  before: number | null = null,
) => ({
  id,
  displayName,
  active: true,
  mainRole: null,
  metadata: {
    byRange: season(points, games),
    byPrevious: before === null ? null : season(before, games - 1),
  },
});

const ROUNDS = [
  { season: 2027, number: 1, date: '2026-12-05T10:00:00Z' },
  { season: 2027, number: 2, date: '2026-12-12T10:00:00Z' },
  { season: 2027, number: 3, date: '2026-12-19T10:00:00Z' },
];

const answer = (
  players: ReturnType<typeof player>[],
  previous: string | null = null,
) => ({
  from: null,
  to: null,
  previous,
  games: 10,
  drafts: 0,
  positionalGames: 0,
  rounds: ROUNDS,
  players,
});

describe('StatsBoardPageComponent (S10.30), the former look: FF_PUBLIC_STATS_LEADERS is off', () => {
  let range: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    range = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'stats', component: StatsBoardPageComponent }]),
        {
          provide: FEATURE_FLAGS,
          useValue: {
            ...FEATURES,
            FF_PUBLIC_STATS_LEADERS: {
              ...FEATURES.FF_PUBLIC_STATS_LEADERS,
              enabled: false,
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(StatsBoardPageComponent, {
      set: { providers: [{ provide: PlayersService, useValue: { range } }] },
    });
  });

  afterEach(() => vi.useRealTimers());

  const head = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll('thead th')].find(th =>
      th.querySelector('button.sort')?.textContent?.trim().startsWith(label),
    );

  // A quick answer keeps the skeleton its second (steadyLoading)
  async function open(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    TestBed.tick();
    vi.advanceTimersByTime(MIN_LOADING_MS);
    harness.detectChanges();
    return harness;
  }

  it('a season from the address asks the server for its rounds and ranks by points', async () => {
    range.mockReturnValue(
      of(answer([player('a', 'Anna', 5), player('b', 'Bob', 9)])),
    );
    const h = await open('/stats?season=24-25');
    expect(range).toHaveBeenCalledWith({ from: '2025-1', to: '2025-53' });
    const el = h.routeNativeElement!;
    const names = [...el.querySelectorAll('tbody sfl-player-chip')].map(c =>
      c.textContent?.trim(),
    );
    expect(names[0]).toContain('Bob');
    expect(names[1]).toContain('Anna');
    expect(head(el, 'Total')?.getAttribute('aria-sort')).toBe('none');
  });

  it('the sort comes from the address and says itself in aria-sort', async () => {
    range.mockReturnValue(
      of(answer([player('a', 'Anna', 5, 4), player('b', 'Bob', 9, 2)])),
    );
    const h = await open('/stats?scope=career&sort=-days');
    const el = h.routeNativeElement!;
    expect(head(el, 'Games')?.getAttribute('aria-sort')).toBe('descending');
    expect(el.querySelector('tbody tr')?.textContent).toContain('Anna');
    // The place stays the place of the points
    expect(el.querySelector('tbody td')?.textContent?.trim()).toBe('2');
  });

  it('the career asks for every game, a choice goes to the address', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?scope=career');
    expect(range).toHaveBeenCalledWith({});
    const router = TestBed.inject(Router);
    const cards = [...h.routeNativeElement!.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Cards',
    )!;
    cards.click();
    await vi.runAllTimersAsync();
    expect(router.url).toContain('view=cards');
    expect(router.url).toContain('scope=career');
  });

  it('in Russian a choice works by its key and the numbers have a comma (S10.211)', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    range.mockReturnValue(of(answer([player('a', 'Anna', 9, 6)])));
    const h = await open('/stats?scope=career&values=game&min=5');
    const el = h.routeNativeElement!;
    expect(head(el, 'Очки')).toBeDefined();
    expect(el.querySelector('td.pts')?.textContent?.trim()).toBe('1,5');
    const cards = [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Карточки',
    )!;
    cards.click();
    await vi.runAllTimersAsync();
    expect(TestBed.inject(Router).url).toContain('view=cards');
    showLanguage('en');
  });

  it('shows 50 rows and the next 50 on "Show more"', async () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      player(`p${i}`, `P${i}`, i),
    );
    range.mockReturnValue(of(answer(many)));
    const h = await open('/stats?scope=career');
    const el = h.routeNativeElement!;
    expect(el.querySelectorAll('tbody tr').length).toBe(50);
    const more = [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === 'Show more',
    )!;
    more.click();
    h.detectChanges();
    expect(el.querySelectorAll('tbody tr').length).toBe(60);
  });

  it('per game hides a player under the threshold of games', async () => {
    range.mockReturnValue(
      of(answer([player('a', 'Anna', 9, 2), player('b', 'Bob', 9, 6)])),
    );
    const h = await open('/stats?scope=career&values=game&min=5');
    const rows = h.routeNativeElement!.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Bob');
  });

  it('no positional games: no switch of the system', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?season=24-25');
    const el = h.routeNativeElement!;
    expect(el.querySelector('[aria-label="Scoring system"]')).toBeNull();
    expect(
      el.querySelector('[data-testid="stats-rules"]')?.textContent,
    ).toContain('exists from S26/27');
  });

  /** The labels of the two header rows: the group Goals over its kinds. */
  const heads = (el: HTMLElement) => {
    const [top, sub] = [...el.querySelectorAll('thead tr')];
    const label = (th: Element) =>
      (th.querySelector('button.sort') ?? th).textContent
        ?.replace(/[↑↓]/g, '')
        .trim();
    return {
      group: top.querySelector('th[colspan]'),
      kinds: [...(sub?.querySelectorAll('th:not([data-strength])') ?? [])].map(
        label,
      ),
    };
  };
  /** The columns of the table: the top row of the head with its spans. */
  const leaves = (el: HTMLElement) =>
    [...el.querySelectorAll('thead tr:first-child th')].reduce(
      (n, th) => n + Number(th.getAttribute('colspan') ?? 1),
      0,
    );

  it('Goals is a group over the kinds; Ancient knows foot and head only', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?season=24-25');
    const el = h.routeNativeElement!;
    const { group, kinds } = heads(el);
    expect(group?.textContent?.trim()).toBe('Goals');
    expect(group?.getAttribute('colspan')).toBe('3');
    expect(kinds).toEqual(['Total', 'Foot', 'Head']);
    expect(el.querySelectorAll('tbody tr:first-child td').length).toBe(
      leaves(el),
    );
    expect(head(el, 'Total')?.getAttribute('aria-sort')).toBe('none');
  });

  it('the positional system adds penalties and own goals to the group', async () => {
    const anna = player('a', 'Anna', 5);
    const byRange = {
      ...anna.metadata.byRange,
      positionalRatingSystem: { plusMinus: 1, lastResult: 0, totalPoints: 7 },
    };
    range.mockReturnValue(
      of({
        ...answer([{ ...anna, metadata: { ...anna.metadata, byRange } }]),
        positionalGames: 10,
      }),
    );
    const h = await open('/stats?system=positional');
    const el = h.routeNativeElement!;
    const { group, kinds } = heads(el);
    expect(group?.getAttribute('colspan')).toBe('5');
    expect(kinds).toEqual(['Total', 'Foot', 'Head', 'Pen', 'OG']);
    expect(el.querySelectorAll('tbody tr:first-child td').length).toBe(
      leaves(el),
    );
  });

  it('the form marks the games of an injury in the positional system', async () => {
    const anna = player('a', 'Anna', 5);
    const byRange = {
      ...anna.metadata.byRange,
      positionalRatingSystem: {
        plusMinus: 1,
        lastResult: 0,
        totalPoints: 7,
        gamesOutcomes: ['W', 'L', 'W'],
        gamesInjured: [1],
      },
    };
    range.mockReturnValue(
      of({
        ...answer([{ ...anna, metadata: { ...anna.metadata, byRange } }]),
        positionalGames: 10,
      }),
    );
    const h = await open('/stats?system=positional');
    const dots = h.routeNativeElement!.querySelector('tbody sfl-form-dots')!;
    expect(
      [...dots.querySelectorAll(':scope > span')].map(s =>
        s.classList.contains('hurt'),
      ),
    ).toEqual([false, true, false]);
  });

  it('a guest has no choice of drafts and never asks for them', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?drafts=1');
    expect(
      h.routeNativeElement!.querySelector('[data-testid="drafts"]'),
    ).toBeNull();
    expect(range.mock.calls.at(-1)![0]).not.toHaveProperty('drafts');
  });

  it('who confirms games may count the drafts; the table says it is not the ranking', async () => {
    TestBed.overrideProvider(AuthService, {
      useValue: { can: (k: string) => k === 'games.confirm', user: () => null },
    });
    range.mockReturnValue(
      of({ ...answer([player('a', 'Anna', 5)]), drafts: 2 }),
    );
    const h = await open('/stats?drafts=1');
    const el = h.routeNativeElement!;
    const box = el.querySelector<HTMLInputElement>(
      '[data-testid="drafts"] input',
    )!;
    expect(box.checked).toBe(true);
    expect(range.mock.calls.at(-1)![0]).toMatchObject({ drafts: '1' });
    expect(
      el.querySelector('[data-testid="drafts-note"]')?.textContent,
    ).toContain('2 unpublished games');
  });

  it('an empty answer has its own state', async () => {
    range.mockReturnValue(of(answer([])));
    const h = await open('/stats?scope=career');
    expect(h.routeNativeElement!.textContent).toContain('No players');
  });

  it('an empty table offers to show everyone, then says when it fills (S10.167)', async () => {
    range.mockReturnValue(of(answer([])));
    const h = await open('/stats?captains=1&q=nobody');
    const state = () => h.routeNativeElement!.querySelector('sfl-state')!;
    expect(state().textContent).toContain('No players match');
    state().querySelector('button')!.click();
    await vi.advanceTimersByTimeAsync(MIN_LOADING_MS);
    h.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/stats?active=0');
    expect(state().textContent).toContain('No players yet');
    expect(state().textContent).toContain('The next Saturday is');
    expect(state().querySelector('button')?.textContent).toContain('all time');
  });

  it('a failed answer has its own state', async () => {
    range.mockReturnValue(throwError(() => new Error('down')));
    const h = await open('/stats?scope=career');
    expect(h.routeNativeElement!.textContent).toContain(
      'Statistics are not available',
    );
  });

  it('the trend compares the place with the table before the last game', async () => {
    range.mockReturnValue(
      of(
        answer(
          [
            player('a', 'Anna', 9, 3, 2),
            player('b', 'Bob', 5, 3, 4),
            player('c', 'Cleo', 3, 1),
          ],
          '2027-2',
        ),
      ),
    );
    const h = await open('/stats?scope=career');
    const trend = [...h.routeNativeElement!.querySelectorAll('tbody tr')].map(
      tr => tr.querySelector('td.mark sup')?.textContent?.trim(),
    );
    expect(trend).toEqual(['▲1', '▼1', 'NEW']);
    // The mark has a cell of its own: a wide NEW does not push the points aside (S10.176)
    const points = [
      ...h.routeNativeElement!.querySelectorAll('tbody td.pts'),
    ].map(td => td.textContent?.trim());
    expect(points.every(text => /^\d+$/.test(text!))).toBe(true);
    expect(h.routeNativeElement!.querySelectorAll('td.mark').length).toBe(3);
  });

  it('the games «from … to …» are a filter of the season: the choice goes to the address', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const el = h.routeNativeElement!;
    const from = el.querySelector<HTMLSelectElement>(
      '[data-testid="stats-from"]',
    )!;
    expect([...from.options].map(o => o.textContent?.trim())).toEqual([
      'First game',
      'Game 1 · 5 December 2026',
      'Game 2 · 12 December 2026',
      'Game 3 · 19 December 2026',
    ]);
    from.value = '2027-2';
    from.dispatchEvent(new Event('change'));
    await vi.runAllTimersAsync();
    expect(TestBed.inject(Router).url).toContain('from=26-27.2');
    expect(range).toHaveBeenLastCalledWith({ from: '2027-2', to: '2027-53' });
    h.detectChanges();
    // The picked game stays shown; the open end reads «Last game»
    expect(from.value).toBe('2027-2');
    const to = el.querySelector<HTMLSelectElement>('[data-testid="stats-to"]')!;
    expect(to.selectedOptions[0].textContent?.trim()).toBe('Last game');
  });

  it('offers the rules of the numbers by a link above the filters, not in them', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const el = h.routeNativeElement!;
    const rules = el.querySelector('nav[aria-label="Rules"]')!;
    expect(
      [...rules.querySelectorAll('a')].map(a => a.getAttribute('href')),
    ).toEqual(['/scoring', '/rules']);
    expect(el.querySelector('.deck a[href="/scoring"]')).toBeNull();
    expect(
      rules.compareDocumentPosition(el.querySelector('.deck')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  const names = (el: HTMLElement) =>
    [...el.querySelectorAll('tbody tr')].map(tr =>
      tr.textContent?.includes('Bob') ? 'Bob' : 'Anna',
    );

  it('shows the active players by default', async () => {
    const away = { ...player('b', 'Bob', 9), active: false };
    range.mockReturnValue(of(answer([player('a', 'Anna', 5), away])));
    const h = await open('/stats');
    expect(names(h.routeNativeElement!)).toEqual(['Anna']);
  });

  it('active=0 shows everyone', async () => {
    const away = { ...player('b', 'Bob', 9), active: false };
    range.mockReturnValue(of(answer([player('a', 'Anna', 5), away])));
    const h = await open('/stats?active=0');
    expect(names(h.routeNativeElement!)).toEqual(['Bob', 'Anna']);
  });

  it('the players row starts with the search, then the activity', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const zone = h.routeNativeElement!.querySelector(
      '[aria-labelledby="zone-players"]',
    )!;
    const order = [...zone.querySelectorAll('input')].map(i => i.type);
    expect(order.slice(0, 3)).toEqual(['search', 'checkbox', 'checkbox']);
  });

  it('the table scrolls in a region of its own, which a keyboard can reach', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const box = h.routeNativeElement!.querySelector('.board-box')!;
    expect(box.getAttribute('role')).toBe('region');
    expect(box.getAttribute('tabindex')).toBe('0');
    expect(box.getAttribute('aria-label')).toContain('Player ranking');
  });

  it('scrolled sideways, the place, the picture and the C stay, the name goes; the picture tells the name (S10.176)', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const el = h.routeNativeElement!;
    const pinned = [...el.querySelectorAll('tbody tr:first-child .pin')];
    expect(pinned.map(c => c.className.match(/pin-\w+/)?.[0])).toEqual([
      'pin-rank',
      'pin-photo',
      'pin-cap',
    ]);
    expect(el.querySelector('td.player')!.classList.contains('pin')).toBe(
      false,
    );
    // One picture in the row, in the pinned cell
    expect(el.querySelectorAll('tbody tr:first-child sfl-avatar').length).toBe(
      1,
    );
    const tip = el.querySelector('td.pin-photo sfl-name-tip')!;
    const hover = () =>
      Object.assign(new Event('pointerenter'), { pointerType: 'mouse' });
    const shown = () => tip.querySelector('[role="tooltip"]');
    tip.dispatchEvent(hover());
    h.detectChanges();
    expect(shown()).toBeNull(); // the name is right beside it

    const box = el.querySelector('.board-box')!;
    Object.defineProperties(box, {
      scrollLeft: { value: 200 },
      scrollWidth: { value: 900 },
      clientWidth: { value: 300 },
    });
    box.dispatchEvent(new Event('scroll'));
    h.detectChanges();
    tip.dispatchEvent(hover());
    h.detectChanges();
    expect(shown()?.textContent).toContain('Anna');
  });

  it('marks the captains and filters them with a box of their own', async () => {
    // A captain of a game of the period; the flag of the card counts for nothing
    const bob = player('b', 'Bob', 3);
    const cap = {
      ...bob,
      metadata: {
        ...bob.metadata,
        byRange: { ...bob.metadata.byRange, captainedGamesIds: ['g1'] },
      },
    };
    const flagged = { ...player('c', 'Cleo', 1), isCaptain: true };
    range.mockReturnValue(of(answer([player('a', 'Anna', 5), cap, flagged])));
    const h = await open('/stats?captains=1');
    const rows = h.routeNativeElement!.querySelectorAll('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].querySelector('td.player')!.textContent).toContain('Bob');
    // The strip with the C is a column of its own: it stays when the name scrolls away
    const strip = rows[0].querySelector('td.pin-cap')!;
    expect(strip.querySelector('.cap')?.textContent?.trim()).toBe('C');
    expect(strip.textContent).toContain('Captain');
    expect(rows[0].querySelector('td.rank .cap')).toBeNull();
    // The captains are placed among themselves
    expect(rows[0].querySelector('td.rank')?.textContent?.trim()).toBe('1');
  });

  it('the role filter is there only in the positional system', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const roles = () =>
      h.routeNativeElement!.querySelector('sfl-position-select');
    expect(roles()).toBeNull();
    await h.navigateByUrl('/stats?system=positional');
    TestBed.tick();
    vi.advanceTimersByTime(MIN_LOADING_MS);
    h.detectChanges();
    expect(roles()).not.toBeNull();
  });

  it('the search waits for a pause in typing', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const input =
      h.routeNativeElement!.querySelector<HTMLInputElement>('#stats-q')!;
    const router = TestBed.inject(Router);
    input.value = 'an';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(SEARCH_DELAY_MS - 50);
    expect(router.url).not.toContain('q=');
    input.value = 'ann';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS);
    expect(router.url).toContain('q=ann');
  });

  it('the modes go from the whole to the part; min. games only with per game', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats');
    const el = h.routeNativeElement!;
    const mode = el.querySelector('sfl-segmented[aria-label="Mode"]')!;
    expect(
      [...mode.querySelectorAll('button')].map(b => b.textContent?.trim()),
    ).toEqual(['Career', 'Season']);
    expect(el.querySelector('input.min')).toBeNull();
    const perGame = [
      ...el.querySelectorAll<HTMLButtonElement>(
        'sfl-segmented[aria-label="Numbers"] button',
      ),
    ].find(b => b.textContent?.trim() === 'Per game')!;
    perGame.click();
    await vi.runAllTimersAsync();
    h.detectChanges();
    expect(TestBed.inject(Router).url).toContain('min=5');
    expect(el.querySelector<HTMLInputElement>('input.min')?.value).toBe('5');
  });

  it('a cell of the beach pitch filters by that position; All clears it', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?system=positional');
    const select = h.fixture.debugElement.query(
      By.directive(PositionSelectComponent),
    ).componentInstance as PositionSelectComponent;
    select.picked.emit({ role: 'DEF', detail: 'SEA' });
    await vi.runAllTimersAsync();
    const router = TestBed.inject(Router);
    expect(router.url).toContain('role=DS');
    h.detectChanges();
    const all = h.routeNativeElement!.querySelector<HTMLButtonElement>(
      '[aria-label="Main position"] button[aria-pressed]',
    )!;
    expect(all.getAttribute('aria-pressed')).toBe('false');
    all.click();
    await vi.runAllTimersAsync();
    expect(router.url).not.toContain('role=');
  });

  it('the empty pitch reads «Position» with no filter and «No position» for players without one', async () => {
    range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    const h = await open('/stats?system=positional&role=None');
    const trigger = () =>
      h.routeNativeElement!.querySelector('sfl-position-select button.trigger')!
        .textContent;
    expect(trigger()).toContain('No position');
    TestBed.inject(Router).navigateByUrl('/stats?system=positional');
    await vi.runAllTimersAsync();
    h.detectChanges();
    expect(trigger()).toContain('Position');
    expect(trigger()).not.toContain('No position');
  });

  describe('the strength of a player (S10.152)', () => {
    const cells = (el: HTMLElement, which: string) =>
      [...el.querySelectorAll(`tbody td[data-strength="${which}"]`)].map(td =>
        td.textContent?.trim(),
      );

    it('a season shows the strength of the season and of the career, asked apart', async () => {
      range.mockImplementation((q: { from?: string }) =>
        of(
          q.from
            ? answer([player('a', 'Anna', 6, 3), player('b', 'Bob', 0, 3)])
            : answer([player('a', 'Anna', 30, 10), player('b', 'Bob', 10, 10)]),
        ),
      );
      const h = await open('/stats?season=26-27');
      const el = h.routeNativeElement!;
      expect(range).toHaveBeenCalledWith({});
      expect(
        el
          .querySelector('[data-testid="strength-group"]')
          ?.getAttribute('colspan'),
      ).toBe('2');
      // Season: the mean 1; Anna (6 + 5) / 8 = 1.38, Bob 5 / 8 = 0.63
      expect(cells(el, 'period')).toEqual(['1.38', '0.63']);
      // Career: the mean 2; Anna (30 + 10) / 15 = 2.67, Bob 20 / 15 = 1.33
      expect(cells(el, 'career')).toEqual(['2.67', '1.33']);
      expect(
        el.querySelector('th[data-strength="period"] sfl-icon'),
      ).not.toBeNull();
    });

    it('the whole career has one column and asks once', async () => {
      range.mockReturnValue(
        of(answer([player('a', 'Anna', 30, 10), player('b', 'Bob', 10, 10)])),
      );
      const h = await open('/stats?scope=career');
      const el = h.routeNativeElement!;
      expect(range).toHaveBeenCalledTimes(1);
      expect(el.querySelector('th[data-strength="period"]')).toBeNull();
      expect(cells(el, 'career')).toEqual(['2.67', '1.33']);
    });

    it('per game does not divide the strength again', async () => {
      range.mockReturnValue(
        of(answer([player('a', 'Anna', 30, 10), player('b', 'Bob', 10, 10)])),
      );
      const h = await open('/stats?scope=career&values=game');
      expect(cells(h.routeNativeElement!, 'career')).toEqual(['2.67', '1.33']);
    });

    it('sorts by the strength', async () => {
      range.mockReturnValue(
        of(answer([player('a', 'Anna', 30, 10), player('b', 'Bob', 10, 10)])),
      );
      const h = await open('/stats?scope=career&sort=strC');
      expect(cells(h.routeNativeElement!, 'career')).toEqual(['1.33', '2.67']);
    });
  });

  describe('the preferences of the person (S10.169)', () => {
    const chosen = () => localStorage.getItem(RATING_SYSTEM_KEY);
    beforeEach(() => {
      localStorage.clear();
      range.mockReturnValue(of(answer([player('a', 'Anna', 5)])));
    });
    afterEach(() => localStorage.clear());

    it('opening the page keeps the system chosen on another page', async () => {
      localStorage.setItem(RATING_SYSTEM_KEY, 'Positional');
      const h = await open('/stats');
      await vi.runAllTimersAsync();
      expect(chosen()).toBe('Positional');
      expect(TestBed.inject(Router).url).toBe('/stats?system=positional');
      expect(
        h
          .routeNativeElement!.querySelector(
            '[aria-label="Scoring system"] [aria-checked="true"]',
          )
          ?.textContent?.trim(),
      ).toBe('Positional');
    });

    it('a link with a system shows it and changes no choice; the switch does', async () => {
      const h = await open('/stats?system=positional');
      await vi.runAllTimersAsync();
      expect(chosen()).toBeNull();
      const ancient = [
        ...h.routeNativeElement!.querySelectorAll<HTMLButtonElement>(
          '[aria-label="Scoring system"] button',
        ),
      ].find(b => b.textContent?.trim() === 'Ancient')!;
      ancient.click();
      await vi.runAllTimersAsync();
      expect(chosen()).toBe('Ancient');
      expect(TestBed.inject(Router).url).toBe('/stats');
    });

    it('opens as the account says and writes it to the address', async () => {
      TestBed.inject(AuthService).setUser({
        id: 'u1',
        email: null,
        roles: ['USER'],
        preferences: { season: 'career', view: 'cards', values: 'game' },
      });
      await open('/stats');
      await vi.runAllTimersAsync();
      expect(range).toHaveBeenCalledWith({});
      expect(range).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(Router).url).toBe(
        '/stats?scope=career&values=game&min=5&view=cards',
      );
    });
  });
});

describe('StatsBoardPageComponent: one row of settings and the leaders (S10.189)', () => {
  let range: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    range = vi
      .fn()
      .mockReturnValue(
        of(
          answer([
            player('a', 'Anna', 5, 3, 1),
            player('b', 'Bob', 10, 6, 4),
            player('c', 'Cleo', 2, 3, 0),
            player('d', 'Dan', 1, 3, 0),
          ]),
        ),
      );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'stats', component: StatsBoardPageComponent }]),
      ],
    });
    TestBed.overrideComponent(StatsBoardPageComponent, {
      set: { providers: [{ provide: PlayersService, useValue: { range } }] },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function open(url: string) {
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl(url);
    await settle(h);
    return { h, el: h.routeNativeElement! };
  }
  async function settle(h: RouterTestingHarness) {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(MIN_LOADING_MS);
    h.detectChanges();
  }
  const text = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('the leaders stand above the table, the search does not change them', async () => {
    const { el } = await open('/stats?q=dan');
    const leaders = [
      ...el.querySelectorAll('[aria-label="Leaders by points"] li'),
    ];
    expect(leaders.map(l => text(l.querySelector('.name')))).toEqual([
      'Bob',
      'Anna',
      'Cleo',
    ]);
    expect(text(leaders[0].querySelector('.points'))).toBe('10 points');
    expect(text(el.querySelector('[data-best="goals"]'))).toContain(
      'and 3 more',
    );
    expect(el.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('a search without a match keeps the field to correct it', async () => {
    const { el } = await open('/stats?q=nobody');
    expect(el.querySelector('#stats-q')).not.toBeNull();
    expect(text(el.querySelector('sfl-state'))).toContain('No players match');
  });

  it('the season and all time are one list', async () => {
    const { h, el } = await open('/stats?from=26-27.2');
    const list = el.querySelector<HTMLSelectElement>(
      '[data-testid="stats-period"]',
    )!;
    expect(text(list.selectedOptions[0])).toBe('S26/27');
    list.value = 'career';
    list.dispatchEvent(new Event('change'));
    await settle(h);
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/stats?scope=career');
    list.value = '2026';
    list.dispatchEvent(new Event('change'));
    await settle(h);
    expect(router.url).toBe('/stats?season=25-26');
  });

  it('the rare filters wait under Filters; the ones that act show themselves and go by a cross', async () => {
    const { h, el } = await open('/stats?from=26-27.2&active=0');
    const more = el.querySelector<HTMLButtonElement>(
      '[data-testid="stats-filters"]',
    )!;
    expect(text(more)).toBe('Filters 2');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[data-testid="stats-from"]')).toBeNull();
    more.click();
    h.detectChanges();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('[data-testid="stats-from"]')).not.toBeNull();
    const chips = () => [
      ...el.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Active filters"] button',
      ),
    ];
    expect(chips().map(c => c.getAttribute('aria-label'))).toEqual([
      'Remove filter: From game 2',
      'Remove filter: With inactive',
    ]);
    chips()[1].click();
    await settle(h);
    expect(TestBed.inject(Router).url).toBe('/stats?from=26-27.2');
    expect(chips()).toHaveLength(1);
  });

  it('the points have a bar against the leader', async () => {
    const { el } = await open('/stats');
    const bars = [...el.querySelectorAll<HTMLElement>('td.pts .meter i')].map(
      i => i.style.width,
    );
    expect(bars).toEqual(['100%', '50%', '20%', '10%']);
  });

  it('a phone opens the short list, the table stays one press away', async () => {
    vi.stubGlobal('matchMedia', () =>
      Object.assign(new EventTarget(), { matches: true }),
    );
    const { h, el } = await open('/stats');
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelectorAll('sfl-stats-lines li').length).toBe(4);
    const table = [
      ...el.querySelectorAll<HTMLButtonElement>('[aria-label="View"] button'),
    ].find(b => text(b) === 'Table')!;
    table.click();
    await settle(h);
    expect(el.querySelector('table')).not.toBeNull();
    expect(TestBed.inject(Router).url).toContain('view=table');
  });
});
