import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { authStub } from '@shared/auth/auth.stub';
import { FEATURE_FLAGS, FEATURES } from '@shared/config/feature-flags';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeComponent } from './home.component';
import { showLanguage } from '@shared/i18n/language';
import { loadTexts } from '@shared/i18n/texts';

const SEASON = 2027;

const player = (id: string, displayName: string, results = [1, 1]) => ({
  id,
  displayName,
  number: 7,
  metadata: {
    bySeason: {
      [SEASON]: {
        totalGames: 2,
        totalGoals: 1,
        totalAssists: 2,
        gamesIds: ['g1', 'g2'],
        gamesResults: results,
        captainedGamesIds: ['g1', 'g2'],
        ancientRatingSystem: { plusMinus: 1, lastResult: 1, totalPoints: 4 },
      },
    },
  },
});
const game = (number: number, season = SEASON) => ({
  id: `g${number}`,
  number,
  season,
  status: 'published',
  playedAt: new Date(Date.UTC(season - 1, 11, number * 7)),
  description: '',
  teams: [
    { id: 'Y', name: 'BMW', color: 'YELLOW' },
    { id: 'R', name: 'HONDA', color: 'RED' },
  ],
  statistics: [
    { playerId: 'a', teamId: 'Y', isCaptain: true, goalsByFoot: 3 },
    { playerId: 'b', teamId: 'R', isCaptain: true },
  ],
  metadata: {
    captainFirstDraft: 'a',
    captainSecondDraft: 'b',
    scoreFirstDraft: 3,
    scoreSecondDraft: 1,
    teamWon: 'Y',
    mvpListIds: ['a'],
  },
});

interface Setup {
  games?: ReturnType<typeof game>[];
  before?: ReturnType<typeof game>[];
  players?: ReturnType<typeof player>[];
  error?: string;
  layout?: boolean;
  skipped?: { number: number; reason: string }[];
  offline?: boolean;
  covers?: (ids: readonly string[]) => unknown;
}

function render({
  games = [game(1), game(2)],
  before = [],
  players = [player('a', 'Otter O.'), player('b', 'Wolf W.', [-1, -1])],
  error,
  layout = true,
  skipped = [],
  offline = false,
  covers = () => of([]),
}: Setup = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: authStub(null) },
      {
        provide: FEATURE_FLAGS,
        useValue: {
          ...FEATURES,
          FF_PUBLIC_HOME_LAYOUT: {
            ...FEATURES.FF_PUBLIC_HOME_LAYOUT,
            enabled: layout,
          },
          FF_PUBLIC_HOME_LAST_GAME: {
            ...FEATURES.FF_PUBLIC_HOME_LAST_GAME,
            enabled: true,
          },
          FF_PUBLIC_HOME_CAPTAINS: {
            ...FEATURES.FF_PUBLIC_HOME_CAPTAINS,
            enabled: true,
          },
        },
      },
    ],
  });
  const answer = <T>(value: T) =>
    offline ? throwError(() => new Error('offline')) : of(value);
  TestBed.overrideComponent(HomeComponent, {
    set: {
      providers: [
        { provide: MediaService, useValue: { find: () => of([]), covers } },
        {
          provide: GameService,
          useValue: {
            find: () => answer(before),
            skipped: () => answer(skipped),
          },
        },
        {
          provide: PlayersService,
          useValue: {
            tournamentEntrants: () => answer({ playerIds: [], calendar: [] }),
            birthdays: () => of([]),
          },
        },
        {
          provide: GamesStore,
          useValue: {
            gamesEntities: signal(games),
            loading: signal(false),
            error: signal(error ?? null),
            initGamesStore: () => undefined,
          },
        },
        {
          provide: PlayersStatsStore,
          useValue: {
            loading: signal(false),
            playersEntities: signal(players),
            captains: signal(players),
          },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(HomeComponent);
  fixture.detectChanges();
  TestBed.tick();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}
const textOf = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const card = (page: HTMLElement, title: string) =>
  [...page.querySelectorAll('sfl-card')].find(c =>
    textOf(c.querySelector('h2, h3')).startsWith(title),
  );

describe('Home (S10.199)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-26T18:00:00Z'));
  });
  afterEach(() => showLanguage('en'));
  afterEach(() => vi.useRealTimers());

  it('the last game and those before it show their previews (S15.21)', () => {
    const page = render({
      covers: ids =>
        of(
          ids.map(gameId => ({
            gameId,
            photos: 2,
            videos: 1,
            cover: { id: gameId, kind: 'photo', variants: [] },
          })),
        ),
    });
    const at = (place: string) =>
      page.querySelector(`${place} sfl-game-cover img`)?.getAttribute('src');
    expect(at('sfl-home-last-game')).toContain('/media/g2/');
    expect(at('.before')).toContain('/media/g1/');
  });

  it('opens with the last game: teams, scorers and MVP', () => {
    const board = render().querySelector('sfl-home-last-game');
    expect(textOf(board)).toContain('Game 2 · 14 December 2026');
    expect(textOf(board)).toContain('Otter O. ×3');
    expect(
      board?.querySelector('a[href="/games/details/2027/2"]'),
    ).not.toBeNull();
  });

  it('the season is told by the faces of the winners, a draw by a handshake (S10.233)', () => {
    const draw = game(3);
    draw.metadata = {
      ...draw.metadata,
      scoreSecondDraft: 3,
      teamWon: null as unknown as string,
    };
    const strip = render({ games: [game(1), draw] }).querySelector(
      'sfl-home-season-strip',
    )!;
    const links = [...strip.querySelectorAll('.cells a')];
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      '/games/details/2027/1',
      '/games/details/2027/3',
    ]);
    expect(links[0].getAttribute('aria-label')).toMatch(
      /^Game 1 · .* · 3:1, Team Otter O\. won$/,
    );
    expect(textOf(links[0].querySelector('sfl-avatar'))).toBe('OT');
    expect(links[1].querySelector('[data-icon-draw]')).not.toBeNull();
    expect(links[1].getAttribute('aria-label')).toMatch(/3:3, draw$/);
    // A Saturday without a game is not a link and says nothing to a screen reader
    expect(
      strip.querySelectorAll('.cells li:not(:has(a)):not([aria-hidden])'),
    ).toHaveLength(0);
    expect(textOf(strip.querySelector('ul'))).toContain('Otter O. 1 win');
  });

  it('puts the two captains of the next Saturday side by side', () => {
    const duel = textOf(render().querySelector('sfl-captains-next'));
    expect(duel).toContain('Otter O.');
    expect(duel).toContain('Wolf W.');
    expect(duel).toContain('VS');
  });

  it('a skipped Saturday has its reason instead of a pair', () => {
    const page = render({
      skipped: Array.from({ length: 52 }, (_, i) => ({
        number: i + 1,
        reason: 'Snow',
      })),
    });
    const board = textOf(page.querySelector('sfl-captains-next'));
    expect(board).toContain('No game this Saturday: Snow');
    expect(board).not.toContain('VS');
  });

  it('shows who leads, who is on a run and the captains', () => {
    const page = render();
    expect(textOf(card(page, 'Top of the season'))).toContain(
      '1 goal, 2 assists',
    );
    const runs = textOf(card(page, 'On a run'));
    expect(runs).toContain('Otter O. 2 wins in a row');
    expect(runs).not.toContain('Wolf');
    expect(textOf(card(page, 'Captains'))).toContain('100%');
  });

  it.each([
    [
      'ru',
      [
        'Последний матч',
        'Команда Otter',
        'Серии побед',
        '1 гол, 2 пер',
        'Матч 2',
      ],
    ],
    [
      'lv',
      [
        'Pēdējā spēle',
        'Komanda Otter',
        'Uzvaru sērijas',
        '1 vārti, 2 rez',
        '2. spēle',
      ],
    ],
  ] as const)(
    'in %s nothing is left in English, and the switch needs no reload (S10.204)',
    async (next, words) => {
      const page = render();
      await loadTexts(next);
      showLanguage(next);
      TestBed.tick();
      // The blocks with made-up data are off for visitors and stay in English
      for (const block of page.querySelectorAll('[data-dummy]')) block.remove();
      const text = textOf(page);
      for (const word of words) expect(text).toContain(word);
      expect(text).not.toMatch(
        /\b(game|goals?|assists?|wins?|won|team|captains?|season|open|saturday|the|of|loading|sign)\b/i,
      );
      expect(textOf(page.querySelector('sfl-form-dots'))).toBe(
        next === 'ru' ? 'П П' : 'Z Z',
      );
    },
  );

  it('a new season without games shows the last game of the season before', () => {
    const page = render({ games: [], before: [game(40, 2026)] });
    expect(textOf(page.querySelector('sfl-home-last-game'))).toContain(
      'Game 40',
    );
  });

  it('an empty league says what will be here', () => {
    const page = render({ games: [], players: [] });
    expect(textOf(page)).toContain('No published games yet');
    expect(textOf(page)).toContain('when the captains tournament has a pair');
    expect(page.querySelector('.before')).toBeNull();
  });

  it('a failed list of games is not an old game shown as the last one', () => {
    const page = render({ games: [], before: [game(40, 2026)], error: 'x' });
    expect(textOf(page.querySelector('sfl-home-last-game'))).toContain(
      'The games did not load',
    );
  });

  it('the rest of Home opens when the extra requests fail', () => {
    const page = render({ offline: true });
    expect(textOf(page.querySelector('sfl-home-last-game'))).toContain(
      'Game 2',
    );
  });

  it('the blocks it replaces do not repeat; without the flag they are back', () => {
    const now = render();
    expect(card(now, 'Last game')).toBeUndefined();
    TestBed.resetTestingModule();
    const former = render({ layout: false });
    expect(former.querySelector('sfl-home-layout')).toBeNull();
    expect(card(former, 'Last game')).toBeDefined();
  });
});
