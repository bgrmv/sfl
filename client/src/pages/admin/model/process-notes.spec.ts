import { TestBed } from '@angular/core/testing';
import { GameService } from '@entities/game';
import { TeamsService } from '@entities/team';
import { firstValueFrom, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProcessNotes, saturdayOf, WeekTakenError } from './process-notes';

const week = { season: 2016, number: 3 };
const old = {
  id: 'g1',
  ...week,
  status: 'new',
  statistics: [],
  staffNote: '',
  version: 4,
};
const games = {
  find: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  lock: vi.fn(),
  unlock: vi.fn(),
};

describe('ProcessNotes (S10.40)', () => {
  let notes: ProcessNotes;
  beforeEach(() => {
    vi.resetAllMocks();
    games.find.mockReturnValue(of([]));
    games.create.mockImplementation(g => of({ id: 'new', ...g }));
    games.update.mockImplementation((_, g) => of(g));
    games.lock.mockReturnValue(of({}));
    games.unlock.mockReturnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        ProcessNotes,
        { provide: GameService, useValue: games },
        {
          provide: TeamsService,
          useValue: { find: () => of([{ id: 't1' }, { id: 't2' }]) },
        },
      ],
    });
    notes = TestBed.inject(ProcessNotes);
  });

  it('the Saturday of a week; none for a number the season does not have', () => {
    expect(saturdayOf(week)).toBe('2015-12-19');
    expect(saturdayOf({ season: 2016, number: 90 })).toBeNull();
  });

  it('a note of a week without a game creates a new game with no squads, on its Saturday', async () => {
    await firstValueFrom(notes.saveNote(week, 'the text'));
    expect(games.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ...week,
        status: 'new',
        staffNote: 'the text',
        statistics: [],
        playedAt: new Date('2015-12-19T12:00:00Z'),
      }),
    );
    expect(games.create.mock.calls[0][0].teams).toHaveLength(2);
  });

  it('a skipped week is created skipped', async () => {
    await firstValueFrom(notes.skip(week));
    expect(games.create.mock.calls[0][0].status).toBe('skipped');
  });

  it('a skipped week keeps its public reason (S10.32)', async () => {
    await firstValueFrom(notes.skip(week, 'Pitch is closed'));
    expect(games.create.mock.calls[0][0]).toMatchObject({
      status: 'skipped',
      skipReason: 'Pitch is closed',
    });
  });

  it('a skipped week comes back as a new game with its note (S10.32)', async () => {
    const skipped = {
      ...old,
      status: 'skipped',
      skipReason: 'Storm',
      staffNote: 'n',
    };
    games.find.mockReturnValue(of([skipped]));
    await firstValueFrom(notes.restore(week));
    expect(games.update).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({
        status: 'new',
        skipReason: '',
        staffNote: 'n',
      }),
      4,
    );
    expect(games.unlock).toHaveBeenCalledWith('g1');
  });

  it.each([[[]], [[old]]])(
    'a week that is not skipped is not brought back (S10.32)',
    async found => {
      games.find.mockReturnValue(of(found));
      await expect(firstValueFrom(notes.restore(week))).rejects.toBeInstanceOf(
        WeekTakenError,
      );
      expect(games.lock).not.toHaveBeenCalled();
    },
  );

  it('an existing new game is locked, saved with the version the person saw, and released', async () => {
    games.find.mockReturnValue(of([old]));
    await firstValueFrom(notes.saveNote(week, 'the text', 3));
    expect(games.lock).toHaveBeenCalledWith('g1');
    expect(games.update).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({ staffNote: 'the text' }),
      3,
    );
    expect(games.unlock).toHaveBeenCalledWith('g1');
    expect(games.create).not.toHaveBeenCalled();
  });

  it('a refused save releases the game and says why', async () => {
    games.find.mockReturnValue(of([old]));
    const refused = new Error('changed');
    games.update.mockReturnValue(throwError(() => refused));
    await expect(firstValueFrom(notes.saveNote(week, 'x'))).rejects.toBe(
      refused,
    );
    expect(games.unlock).toHaveBeenCalledWith('g1');
  });

  it.each([
    { ...old, status: 'draft' },
    { ...old, statistics: [{ id: 's' }] },
  ])('does not write over a game being filled', async game => {
    games.find.mockReturnValue(of([game]));
    await expect(firstValueFrom(notes.skip(week))).rejects.toBeInstanceOf(
      WeekTakenError,
    );
    expect(games.lock).not.toHaveBeenCalled();
  });
});
