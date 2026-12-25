import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PlayersService } from '../api/players.service';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayersStore } from './players.store';

/** `captained`: games he led a team in, by his career metadata (S10.135). */
const player = (id: string, captained: string[] = [], extra = {}) =>
  ({
    id,
    displayName: id,
    shortName: id,
    metadata: { byCareer: { captainedGamesIds: captained } },
    ...extra,
  }) as never;

describe('PlayersStore', () => {
  const service = {
    find: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    anonymize: vi.fn(),
  };
  const snackBar = { open: vi.fn() };

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    service.find
      .mockReset()
      .mockReturnValue(
        of([player('a', [], { isCaptain: true }), player('b', ['g1'])]),
      );
    service.patch.mockReset();
    service.delete.mockReset();
    service.anonymize.mockReset();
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

  it('patch shows the error and leaves the state as it was (6)', () => {
    service.patch.mockReturnValue(throwError(() => new Error('boom')));
    const store = TestBed.inject(PlayersStore);

    store.updateOne({ id: 'a', changes: { displayName: 'x', shortName: 'x' } });

    expect(snackBar.open).toHaveBeenCalled();
    expect(store.playersEntityMap()['a'].displayName).toBe('a');
    expect(store.loading()).toBe(false);
  });

  it('mutating stays true until the last of two parallel commands is done', () => {
    const first = new Subject<unknown>();
    const second = new Subject<unknown>();
    service.patch.mockReturnValueOnce(first).mockReturnValueOnce(second);
    const store = TestBed.inject(PlayersStore);

    store.updateOne({ id: 'a', changes: { displayName: 'x', shortName: 'x' } });
    store.updateOne({ id: 'b', changes: { displayName: 'y', shortName: 'y' } });
    expect(store.mutating()).toBe(true);

    first.next({ id: 'a', displayName: 'x', shortName: 'x' });
    first.complete();
    expect(store.mutating()).toBe(true);

    second.next({ id: 'b', displayName: 'y', shortName: 'y' });
    second.complete();
    expect(store.mutating()).toBe(false);
  });

  it('a second delete of the same player while the first runs is ignored', () => {
    const answer = new Subject<unknown>();
    service.delete.mockReturnValue(answer);
    const store = TestBed.inject(PlayersStore);

    store.deleteOne('a');
    store.deleteOne('a');

    expect(service.delete).toHaveBeenCalledTimes(1);
    answer.next({ id: 'a' });
    answer.complete();
    expect(store.mutating()).toBe(false);
  });

  it('updateOne sends the request and takes the answer (5)', () => {
    service.patch.mockReturnValue(
      of({ id: 'a', displayName: 'new', shortName: 'new' }),
    );
    const store = TestBed.inject(PlayersStore);

    store.updateOne({
      id: 'a',
      changes: { displayName: 'new', shortName: 'new' },
    });

    expect(service.patch).toHaveBeenCalledWith('a', {
      displayName: 'new',
      shortName: 'new',
    });
    expect(store.playersEntityMap()['a'].displayName).toBe('new');
  });

  it('deleteOne removes the player only after the server agrees (5)', () => {
    service.delete.mockReturnValueOnce(throwError(() => new Error('no')));
    const store = TestBed.inject(PlayersStore);

    store.deleteOne('a');
    expect(store.playersEntities()).toHaveLength(2);
    expect(snackBar.open).toHaveBeenCalled();

    service.delete.mockReturnValueOnce(of({ id: 'a' }));
    store.deleteOne('a');
    expect(store.playersEntities().map(p => p.id)).toEqual(['b']);
  });

  it('anonymizeOne takes the player without personal data from the server and says so (S8.4)', () => {
    service.anonymize.mockReturnValue(
      of({ id: 'a', displayName: 'Former player 7', user: { name: '' } }),
    );
    const store = TestBed.inject(PlayersStore);

    store.anonymizeOne('a');

    expect(service.anonymize).toHaveBeenCalledWith('a');
    expect(store.playersEntityMap()['a'].displayName).toBe('Former player 7');
    expect(snackBar.open).toHaveBeenCalledWith(
      'Player anonymized',
      undefined,
      expect.anything(),
    );
  });

  it('anonymizeOne keeps the player as he was when the server refuses', () => {
    service.anonymize.mockReturnValue(throwError(() => new Error('no')));
    const store = TestBed.inject(PlayersStore);

    store.anonymizeOne('a');

    expect(store.playersEntityMap()['a'].displayName).toBe('a');
    expect(snackBar.open).toHaveBeenCalled();
  });
});
