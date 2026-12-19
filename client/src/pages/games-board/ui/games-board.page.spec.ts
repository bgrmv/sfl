import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService, GamesStore } from '@entities/game';
import { PlayersService, PlayersStore } from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { seasonOf } from '@sfl/domain';
import { describe, expect, it, vi } from 'vitest';
import { GamesBoardPageComponent } from './games-board.page';

const season = seasonOf(new Date());
const game = (number: number, status: string) => ({
  id: `g${number}`,
  number,
  season,
  status,
  playedAt: new Date(Date.UTC(season - 1, 11, 6 + number * 7)),
  teams: [
    { id: 'T1', name: 'BMW' },
    { id: 'T2', name: 'HONDA' },
  ],
  statistics: [],
  metadata: { scoreFirstDraft: 3, scoreSecondDraft: 1, mvpListIds: [] },
});

function render(games: unknown[], loading = false) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      // The staff: everything the server gives it must still stay out of the public list
      { provide: AuthService, useValue: { can: () => true, user: () => null } },
    ],
  });
  TestBed.overrideComponent(GamesBoardPageComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: {} },
        {
          provide: GamesStore,
          useValue: {
            loading: signal(loading),
            initGamesStore: vi.fn(),
            gamesEntities: signal(games),
          },
        },
        { provide: PlayersService, useValue: {} },
        {
          provide: PlayersStore,
          useValue: { loading: signal(false), playersEntities: signal([]) },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(GamesBoardPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('GamesBoardPageComponent: the public games list (S10.102)', () => {
  it('shows published games only, without status, Edit or Create game, even to the staff', () => {
    const el = render([
      game(1, 'published'),
      game(2, 'draft'),
      game(3, 'skipped'),
    ]);

    const rows = [...el.querySelectorAll('tbody tr')].map(r =>
      r.textContent?.trim(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('Game 1');
    const head = el.querySelector('thead')?.textContent ?? '';
    expect(head).not.toContain('Status');
    expect(el.querySelector('table')?.textContent).not.toMatch(
      /Draft|Published|Skipped|Edit/,
    );
    expect(el.textContent).not.toContain('Create game');
  });

  it('the filters do not offer the goals of a draft', () => {
    const el = render([game(1, 'published')]);

    const options = [...el.querySelectorAll('option')].map(o =>
      o.textContent?.trim(),
    );
    expect(options.join(' ')).not.toMatch(/draft|Status/i);
  });

  it('a season without published games says so with a card', () => {
    const el = render([game(2, 'draft')]);

    expect(el.querySelector('table')).toBeNull();
    const state = el.querySelector('sfl-state');
    expect(state?.textContent).toContain('No games yet');
  });

  it('while the games load, a skeleton stands in for the table', () => {
    const el = render([], true);

    expect(el.querySelector('sfl-state[kind="loading"]')).not.toBeNull();
    expect(el.querySelector('[role=status]')).not.toBeNull();
  });
});
