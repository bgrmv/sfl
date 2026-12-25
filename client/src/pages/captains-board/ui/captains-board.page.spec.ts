import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTAINS_CALENDARS, seasonOf } from '@sfl/domain';
import { GameService } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { of } from 'rxjs';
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
  return fixture.nativeElement as HTMLElement;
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
