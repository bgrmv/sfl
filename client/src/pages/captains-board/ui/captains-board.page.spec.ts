import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTAINS_CALENDARS, seasonOf } from '@sfl/domain';
import { GameService } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of, throwError, type Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptainsBoardPageComponent } from './captains-board.page';

/** The season with a calendar whose names no player here has. */
const season = 2027;

const captain = (id: string, nickname: string) => ({
  id,
  nickname,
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
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(roles) },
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
          useValue: { tournamentEntrants: () => of({ playerIds: [] }) },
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
    expect(CAPTAINS_CALENDARS[season]?.length).toBeGreaterThan(0);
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
    expect(played.map(words)).toEqual(['1 Wolf Lynx 1:3', '2 Lynx Wolf 0:4']);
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
