import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { PlayersService } from '@entities/player';
import { TeamsService } from '@entities/team';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EnumGameMode } from './game-mode';
import { GameService, GamesStore } from '@entities/game';
import { NewGameStore } from './new-game.store';

const teams = [
  { id: 't1', name: 'BMW' },
  { id: 't2', name: 'HONDA' },
];

describe('NewGameStore', () => {
  const gameService = {
    find: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  };
  const teamsService = { find: vi.fn() };
  const playersService = { find: vi.fn() };
  const router = { navigate: vi.fn() };
  const snackBar = { open: vi.fn() };

  beforeEach(() => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    gameService.find.mockReset();
    gameService.create.mockReset();
    gameService.update.mockReset();
    teamsService.find.mockReset().mockReturnValue(of(teams));
    playersService.find.mockReset().mockReturnValue(of([]));
    router.navigate.mockReset();
    snackBar.open.mockReset();

    TestBed.configureTestingModule({
      providers: [
        NewGameStore,
        { provide: GameService, useValue: gameService },
        { provide: TeamsService, useValue: teamsService },
        { provide: PlayersService, useValue: playersService },
        { provide: Router, useValue: router },
        { provide: MatSnackBar, useValue: snackBar },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({})),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('opens in the create mode without an artificial delay (7)', () => {
    const store = TestBed.inject(NewGameStore);

    expect(store.mode()).toBe(EnumGameMode.Create);
    expect(store.loading()).toBe(false);
  });

  it('a failed load does not kill initGame: the next call works (1)', () => {
    teamsService.find.mockReturnValueOnce(throwError(() => new Error('down')));
    const store = TestBed.inject(NewGameStore);

    expect(store.mode()).toBe(EnumGameMode.Unknown);
    expect(store.loading()).toBe(false);

    store.initGame();
    expect(store.mode()).toBe(EnumGameMode.Create);
  });

  it('a save keeps the public reason of a skipped week (S10.32)', () => {
    gameService.create.mockReturnValue(of({ season: 2026, number: 3 }));
    const store = TestBed.inject(NewGameStore);
    store.updateGameFields({ skipReason: 'Pitch is closed' });
    store.saveGame();
    expect(gameService.create).toHaveBeenCalledWith(
      expect.objectContaining({ skipReason: 'Pitch is closed' }),
    );
  });

  it('a second save while the first runs sends one request (8)', () => {
    const answer = new Subject<unknown>();
    gameService.create.mockReturnValue(answer);
    const store = TestBed.inject(NewGameStore);

    store.saveGame();
    store.saveGame();
    expect(gameService.create).toHaveBeenCalledTimes(1);
    expect(store.saving()).toBe(true);

    // An HTTP request answers once and completes
    answer.next({ season: 2026, number: 3 });
    answer.complete();
    expect(store.saving()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['admin', 'wizard', 2026, 3]);
  });

  it('a created game leaves for the address given to the save, else for its wizard (S10.81)', () => {
    gameService.create.mockReturnValue(of({ season: 2026, number: 3 }));
    const store = TestBed.inject(NewGameStore);

    store.saveGame(['/admin/confirm']);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/confirm']);
  });

  it('a created game runs its after-step first, then leaves; a failed after-step still leaves (S10.125)', () => {
    gameService.create.mockReturnValue(
      of({ id: 'g9', season: 2026, number: 3 }),
    );
    const store = TestBed.inject(NewGameStore);
    const after = new Subject<unknown>();
    const onCreated = vi.fn(() => after);

    store.saveGame({ next: ['/admin/review'], onCreated });
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'g9' }),
    );
    expect(router.navigate).not.toHaveBeenCalled();
    after.next(null);
    after.complete();
    expect(router.navigate).toHaveBeenCalledWith(['/admin/review']);

    router.navigate.mockReset();
    store.saveGame({
      onCreated: () => throwError(() => new Error('todo down')),
      query: { step: 3 },
    });
    expect(snackBar.open).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['admin', 'wizard', 2026, 3], {
      queryParams: { step: 3 },
    });
  });

  it('a created game refreshes the games of the admin, so the lists show it without a reload', () => {
    const games = { initGamesStore: vi.fn() };
    TestBed.overrideProvider(GamesStore, { useValue: games });
    TestBed.configureTestingModule({
      providers: [{ provide: GamesStore, useValue: games }],
    });
    gameService.create.mockReturnValue(of({ season: 2027, number: 3 }));

    TestBed.inject(NewGameStore).saveGame(['/admin/review']);

    expect(games.initGamesStore).toHaveBeenCalledTimes(1);
  });

  it('a failed save shows the error and unlocks the button (8)', () => {
    gameService.create.mockReturnValue(throwError(() => new Error('no')));
    const store = TestBed.inject(NewGameStore);

    store.saveGame();

    expect(snackBar.open).toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('updateGame takes the answer of the server without a reload (9)', () => {
    gameService.update.mockReturnValue(
      of({
        id: 'g1',
        number: 4,
        season: 2026,
        playedAt: '2026-01-03',
        kornatovskyNote: null,
      }),
    );
    const store = TestBed.inject(NewGameStore);
    const loads = teamsService.find.mock.calls.length;

    store.updateGame();

    expect(teamsService.find.mock.calls.length).toBe(loads);
    expect(store.game().number).toBe(4);
    expect(store.game().kornatovskyNote).toBe('');
    expect(store.initialValue()?.number).toBe(4);
    expect(store.saving()).toBe(false);
  });

  it('a refused save is kept as failed until the next save succeeds (S10.144)', () => {
    const store = TestBed.inject(NewGameStore);
    store.updateGameFields({ id: 'g1' });
    gameService.update.mockReturnValue(throwError(() => new Error('down')));

    store.updateGame();
    expect(store.saveFailed()).toBe(true);

    gameService.update.mockReturnValue(
      of({ id: 'g1', number: 4, season: 2026 }),
    );
    store.updateGame();
    expect(store.saveFailed()).toBe(false);
  });

  it('a failed creation is kept as failed (S10.144)', () => {
    gameService.create.mockReturnValue(throwError(() => new Error('no')));
    const store = TestBed.inject(NewGameStore);

    store.saveGame();
    expect(store.saveFailed()).toBe(true);
  });

  it('the changes are seen even while the form has errors (S10.144)', () => {
    const store = TestBed.inject(NewGameStore);
    expect(store.errors().size).toBeGreaterThan(0);
    expect(store.hasChanges()).toBe(false);

    store.updateGameFields({ kornatovskyNote: 'changed' });
    expect(store.isFormChanged()).toBe(false);
    expect(store.hasChanges()).toBe(true);
  });

  it('a game that is not found: mode Unknown and the user is told (5)', () => {
    gameService.find.mockReturnValue(of([]));
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        paramMap: of(convertToParamMap({ season: '2026', number: '9' })),
        queryParamMap: of(convertToParamMap({})),
      },
    });

    const store = TestBed.inject(NewGameStore);

    expect(store.mode()).toBe(EnumGameMode.Unknown);
    expect(store.loading()).toBe(false);
    expect(snackBar.open).toHaveBeenCalledWith(
      'Game not found',
      'Close',
      expect.anything(),
    );
  });

  it('opens with empty teams without an exception', () => {
    teamsService.find.mockReturnValue(of([]));
    const store = TestBed.inject(NewGameStore);

    expect(store.mode()).toBe(EnumGameMode.Create);
    expect(store.isFormChanged()).toBe(false);
  });

  it('the errors of the form follow the data at once, they are not stored', () => {
    const store = TestBed.inject(NewGameStore);

    expect(store.errors().size).toBeGreaterThan(0);
    expect(store.errors().has('statistics:teamA:atleastOne')).toBe(true);
  });

  it('a saved new game that is only a note has no errors: its note can be saved (S10.40)', () => {
    const store = TestBed.inject(NewGameStore);
    store.updateGameFields({ id: 'g1' });
    expect(store.errors().size).toBe(0);
    store.updateGameFields({ status: 'draft' as never });
    expect(store.errors().size).toBeGreaterThan(0);
  });

  it('the order of the goals places the totals: it does not change them and is sent only when complete (S10.27)', () => {
    gameService.update.mockReturnValue(
      of({ id: 'g1', number: 1, season: 2026 }),
    );
    const store = TestBed.inject(NewGameStore);
    store.updateGameFields({ id: 'g1' });
    store.initEntityStatistics([
      {
        id: 't1~a',
        playerId: 'a',
        teamId: 't1',
        goalsByFoot: 0,
        goalsByHead: 2,
        goalsByPenalty: 0,
        goalsByOwn: 0,
        assists: 0,
        isMVP: false,
        isCaptain: true,
        isDual: false,
        position: null,
      } as never,
    ]);
    const events = [
      {
        n: 1,
        kind: 'head' as const,
        teamId: 't1',
        authorId: 'a',
        assistIds: [],
      },
    ];

    // One header of two: the order is not complete, the game goes without it
    store.setEvents(events);
    store.updateGame();
    expect(store.statisticsEntities()[0]).toMatchObject({ goalsByHead: 2 });
    expect(gameService.update.mock.calls[0][1].events).toBeUndefined();
    expect(store.game().events).toEqual(events);

    const both = [...events, { ...events[0], n: 2 }];
    store.setEvents(both);
    store.updateGame();
    expect(gameService.update.mock.calls[1][1].events).toEqual(both);
  });

  it('a choice made while the save is on its way is not lost (S10.213)', () => {
    const answer = new Subject<unknown>();
    gameService.update.mockReturnValue(answer as never);
    const store = TestBed.inject(NewGameStore);
    store.updateGameFields({ id: 'g1', staffNote: 'first' });
    store.updateGame();
    store.updateGameFields({ staffNote: 'second' });
    answer.next({
      id: 'g1',
      number: 1,
      season: 2026,
      staffNote: 'first',
      teams: [],
      statistics: [],
    });

    expect(store.game().staffNote).toBe('second');
    expect(store.game().number).toBe(1);
    expect(store.initialValue()?.staffNote).toBe('first');
    expect(store.hasChanges()).toBe(true);
  });
});
