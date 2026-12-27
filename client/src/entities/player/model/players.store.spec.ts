import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PlayersService } from '../api/players.service';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayersStore } from './players.store';

/** `captained`: games he led a team in, by his career metadata (S10.135). */
const player = (id: string, captained: string[] = [], extra = {}) =>
  ({
    id,
    displayName: id,
    metadata: { byCareer: { captainedGamesIds: captained } },
    ...extra,
  }) as never;

describe('PlayersStore', () => {
  const service = { find: vi.fn() };
  const snackBar = { open: vi.fn() };

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    service.find
      .mockReset()
      .mockReturnValue(
        of([player('a', [], { isCaptain: true }), player('b', ['g1'])]),
      );
    snackBar.open.mockReset();
    TestBed.configureTestingModule({
      providers: [
        PlayersStore,
        { provide: PlayersService, useValue: service },
        { provide: MatSnackBar, useValue: snackBar },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('loads without artificial delay and has one source of truth (4, 7)', () => {
    const store = TestBed.inject(PlayersStore);

    expect(store.playersEntities().map(p => p.id)).toEqual(['a', 'b']);
    expect(store.loading()).toBe(false);
    expect(store.captains().map(p => p.id)).toEqual(['b']);
  });

  it('a failed load keeps the error and can be repeated (2, 6)', () => {
    service.find.mockReturnValueOnce(throwError(() => new Error('down')));
    const store = TestBed.inject(PlayersStore);

    expect(store.error()).toBeTruthy();
    expect(store.loading()).toBe(false);

    store.load();
    expect(store.error()).toBeNull();
    expect(store.playersEntities()).toHaveLength(2);
  });

  it('a captain is who led a team in a game; the old flag of the card counts for nothing (S10.135)', () => {
    const store = TestBed.inject(PlayersStore);

    expect(store.captains().map(p => p.id)).toEqual(['b']);
  });

  it('a created player joins the list without a new load', () => {
    const store = TestBed.inject(PlayersStore);

    store.add(player('c'));

    expect(store.playersEntities().map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(service.find).toHaveBeenCalledTimes(1);
  });
});
