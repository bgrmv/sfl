import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { seasonOf } from '@sfl/domain';
import { GameService } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError, type Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { CaptainsBracketComponent } from './captains-bracket';
import { CaptainsBoardPageComponent } from './captains-board.page';

/** The season with a calendar whose names no player here has. */
const season = 2027;

const captain = (id: string, displayName: string) => ({
  id,
  displayName,
  metadata: {
    bySeason: {
      [season]: {
        totalGames: 3,
        gamesIds: ['g1', 'g2', 'g3'],
        gamesResults: [-1, 1, 1],
        gamesMaxWinStreak: 2,
        captainedGamesIds: ['g1', 'g2'],
        totalPlayedAsFirstDraft: 3,
        totalPlayedAsSecondDraft: 0,
        ancientRatingSystem: { plusMinus: 9, lastResult: 1, totalPoints: 4 },
      },
    },
  },
});
const game = (
  number: number,
  first: string,
  second: string,
  score: number[],
) => ({
  id: `g${number}`,
  number,
  season,
  status: 'published',
  playedAt: new Date(Date.UTC(2026, 11, number * 7)),
  statistics: [],
  metadata: {
    captainFirstDraft: first,
    captainSecondDraft: second,
    scoreFirstDraft: score[0],
    scoreSecondDraft: score[1],
  },
});

function render(
  roles: string[] | null,
  players = [captain('a', 'Wolf'), captain('b', 'Lynx')],
  skipped: () => Observable<{ number: number }[]> = () => of([]),
  view?: string,
  duel = false,
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_PUBLIC_CAPTAINS_DUEL: {
            ...FEATURES.FF_PUBLIC_CAPTAINS_DUEL,
            enabled: duel,
          },
        },
      },
    ],
  });
  TestBed.overrideComponent(CaptainsBoardPageComponent, {
    set: {
      providers: [
        {
          provide: GameService,
          useValue: {
            skipped,
            find: ({ season: s }: { season: number }) =>
              of(
                s === season
                  ? [game(1, 'a', 'b', [1, 3]), game(2, 'b', 'a', [0, 4])]
                  : [],
              ),
          },
        },
        {
          provide: PlayersService,
          useValue: {
            tournamentEntrants: () =>
              of({ playerIds: [], calendar: [], unknown: ['Ghost'] }),
          },
        },
        {
          provide: PlayersStatsStore,
          useValue: {
            loading: signal(false),
            captains: signal(players),
            playersEntities: signal(players),
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(CaptainsBoardPageComponent);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  if (view) {
    [...page.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === view)!
      .click();
    fixture.detectChanges();
  }
  return page;
}

describe('CaptainsBoardPageComponent (S10.165)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('the names the calendar does not know are shown to the staff only', () => {
    expect(seasonOf(new Date())).toBe(season);
    const note = 'Names of the calendar that match no player';
    expect(render(null).textContent).not.toContain(note);
    expect(render(['USER']).textContent).not.toContain(note);
    expect(render(['MODERATOR']).textContent).toContain(note);
  });

  it('the ranking counts only the games the captain led', () => {
    const card = [...render(null).querySelectorAll('sfl-rating-card')].find(c =>
      c.textContent?.includes('Wolf'),
    );
    const text = card?.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('1st draft 1 · 2nd draft 1 · +/− +2');
    expect(text).toContain('Best streak 1');
    expect(
      card?.querySelector('sfl-form-dots')?.textContent?.replace(/\s+/g, ''),
    ).toBe('LW');
  });

  it('no captains: what will be here, when, and where to go (S10.167)', () => {
    const state = [...render(null, []).querySelectorAll('sfl-state')].find(s =>
      s.textContent?.includes('No captains yet'),
    );
    expect(state?.textContent).toContain(
      'The next Saturday is 26 December 2026.',
    );
    expect(state?.querySelector('a[href="/games"]')).not.toBeNull();
  });
});

describe('the view Calendar (S10.137)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const words = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, ' ').trim();

  it('the games played with the result, then the forecast, marked as approximate', () => {
    const page = render(null, undefined, undefined, 'Calendar');
    expect(words(page.querySelector('[data-approximate]'))).toContain(
      'Approximate, it changes every week.',
    );
    const played = [...page.querySelectorAll('tr[data-played]')];
    expect(
      played.map(row => [...row.querySelectorAll('td')].map(words)),
    ).toEqual([
      ['1', 'Wolf', 'Lynx', '1:3'],
      ['2', 'Lynx', 'Wolf', '0:4'],
    ]);
    expect(played[0].querySelector('a')?.getAttribute('href')).toBe(
      `/games/details/${season}/1`,
    );
    expect(played[0].querySelector('.won')?.textContent).toContain('Lynx');
    expect(page.querySelectorAll('tr[data-ahead]')).toHaveLength(43);
    // the ranking gives its place to the calendar
    expect(page.querySelector('sfl-rating-card')).toBeNull();
  });

  it('a skipped week is named and takes a Saturday', () => {
    const page = render(null, undefined, () => of([{ number: 3 }]), 'Calendar');
    expect(words(page.querySelector('[data-skipped]'))).toBe(
      'No game on 19 December 2026.',
    );
    expect(words(page.querySelector('[data-saturdays]'))).toContain(
      'Saturdays left in the season: 49',
    );
  });

  it('the list of skipped weeks did not load: nothing is said about Saturdays', () => {
    const page = render(
      null,
      undefined,
      () => throwError(() => new Error('down')),
      'Calendar',
    );
    expect(page.querySelector('[data-saturdays]')).toBeNull();
    expect(page.querySelectorAll('tr[data-ahead]')).toHaveLength(43);
  });
});

describe('the duel, who wins more, head to head (S10.190)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  const words = (el: Element | null | undefined) =>
    el?.textContent?.replace(/\s+/g, ' ').trim();
  const open = (view?: string, roles: string[] | null = null) =>
    render(roles, undefined, undefined, view, true);

  it('the pair of the next Saturday stands large, in shirts with an armband', () => {
    const board = open().querySelector('sfl-captains-next')!;
    expect(words(board.querySelector('h2'))).toBe(
      'Next Saturday · 26 December 2026',
    );
    expect(board.querySelectorAll('sfl-shirt .band')).toHaveLength(2);
    const names = [...board.querySelectorAll('.name')].map(words);
    expect(names.sort()).toEqual(['Lynx', 'Wolf']);
    expect(words(board)).toContain('1–0–1 as captain');
    expect(words(board.querySelector('footer'))).toContain('this season');
  });

  it('the ranking is a bar of wins; under five games a captain has no place', () => {
    const wins = open().querySelector('sfl-captains-wins')!;
    expect(words(wins.querySelector('h3'))).toBe(
      'Fewer than 5 games as captain',
    );
    const rows = [...wins.querySelectorAll('li')];
    expect(rows.map(r => words(r.querySelector('.place')))).toEqual(['–', '–']);
    expect(words(rows[0])).toContain('1 won, 0 drawn, 1 lost');
    expect(
      [...rows[0].querySelectorAll('.bar i')].map(i => i.className),
    ).toEqual(['w', 'l']);
  });

  it('each of the two captains has the pair in their own row (S10.216)', () => {
    const pairs = open().querySelector('sfl-captains-pairs')!;
    expect(pairs.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(pairs.querySelectorAll('td[data-tone=even]')).toHaveLength(2);
  });

  it('the bracket ends with the champion, unknown until the final', () => {
    const fixture = TestBed.createComponent(CaptainsBracketComponent);
    const side = (name: string | null, seed: number | null, won = false) => ({
      name,
      seed,
      won,
    });
    fixture.componentRef.setInput('rounds', [
      {
        name: 'Final',
        matches: [
          {
            a: side('Wolf', 1, true),
            b: side(null, null),
            score: '3:1',
            game: 52,
          },
        ],
      },
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(words(el.querySelector('.champion'))).toBe('Champion ?');
    expect(words(el.querySelector('.won'))).toBe('1 Wolf');
    expect(words(el.querySelector('.game'))).toContain('Winner');
    expect(words(el.querySelector('.score'))).toBe('Game 52 · 3:1');
    fixture.componentRef.setInput('champion', 'Wolf');
    fixture.detectChanges();
    expect(words(el.querySelector('.champion'))).toBe('Champion Wolf');
  });

  it('the season is a list; the table and the calendar stay as views', () => {
    const page = open('Table');
    expect(
      page.querySelector<HTMLSelectElement>('select[aria-label="Season"]')
        ?.selectedOptions[0].textContent,
    ).toContain('S26/27');
    expect(page.querySelector('sfl-captains-wins')).toBeNull();
    const rows = [...page.querySelectorAll('.k-table tbody tr')];
    // Under five games: no place, as in the cards (S10.216)
    expect(rows.map(r => words(r.querySelector('td')))).toEqual(['–', '–']);
    expect(open('Calendar').querySelectorAll('tr[data-played]')).toHaveLength(
      2,
    );
  });

  it('the names the calendar does not know are still for the staff only', () => {
    const note = 'Names of the calendar that match no player';
    expect(open().textContent).not.toContain(note);
    expect(open(undefined, ['MODERATOR']).textContent).toContain(note);
  });

  it('speaks the language of the page; the views work by their keys (S10.212)', async () => {
    showLanguage('ru');
    await loadTexts('ru');
    const page = open('Календарь');
    expect(words(page.querySelector('[data-approximate]'))).toContain(
      'Примерно, меняется каждую неделю.',
    );
    expect(words(open().querySelector('sfl-captains-wins li'))).toContain(
      'победы: 1, ничьи: 0, поражения: 1',
    );
    showLanguage('en');
  });
});
