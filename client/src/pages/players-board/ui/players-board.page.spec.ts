import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersStatsStore } from '@entities/player';
import { METRICS } from '@shared/config/metric-catalog';
import { describe, expect, it } from 'vitest';
import { PlayersBoardPageComponent } from './players-board.page';

const season = {
  totalGames: 3,
  totalWonGames: 2,
  totalDraws: 0,
  totalLostGames: 1,
  totalGoals: 4,
  totalGoalsByFoot: 2,
  totalGoalsByHead: 2,
  totalGoalsByPenalty: 0,
  totalGoalsByOwn: 0,
  totalAssists: 1,
  totalMvp: 1,
  totalPlayedAsCaptain: 0,
  totalPlayedAsFirstDraft: 0,
  totalPlayedAsSecondDraft: 0,
  gamesIds: ['a', 'b', 'c'],
  gamesResults: [1, -1, 1],
  gamesMaxWinStreak: 1,
  captainedGamesIds: [],
  ancientRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 10 },
  positionalRatingSystem: { plusMinus: 3, lastResult: 1, totalPoints: 14 },
};

describe('PlayersBoardPageComponent: every metric is explained (S10.109)', () => {
  it('every column of a metric has the hint of the catalog; LR is Balance', () => {
    const store = {
      loading: signal(false),
      playersEntities: signal([
        {
          id: 'p1',
          nickname: 'Anna',
          metadata: { bySeason: { '2026': season }, byCareer: season },
        },
      ]),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    // The page provides its own store: the test replaces it there
    TestBed.overrideComponent(PlayersBoardPageComponent, {
      set: { providers: [{ provide: PlayersStatsStore, useValue: store }] },
    });
    const fixture = TestBed.createComponent(PlayersBoardPageComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const heads = [...el.querySelectorAll('thead th[sflsortkey]')];
    expect(heads.length).toBeGreaterThan(5);
    for (const th of heads) {
      const label = th.querySelector('button.sort')?.textContent?.trim() ?? '';
      if (label === 'Player') continue;
      expect(
        th.querySelector('sfl-metric-hint'),
        th.outerHTML.slice(0, 300),
      ).not.toBeNull();
    }
    const names = heads
      .map(th =>
        th.querySelector('sfl-metric-hint button')?.getAttribute('aria-label'),
      )
      .filter(Boolean);
    const known = Object.values(METRICS).map(m => `About ${m.name}`);
    for (const n of names) expect(known).toContain(n);
    expect(el.textContent).toContain('Balance');
    expect(
      heads.map(th => th.querySelector('button.sort')?.textContent?.trim()),
    ).toContain('Balance');
    expect(
      heads.map(th => th.querySelector('button.sort')?.textContent?.trim()),
    ).not.toContain('LR');
  });

  function render(players: unknown[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    TestBed.overrideComponent(PlayersBoardPageComponent, {
      set: {
        providers: [
          {
            provide: PlayersStatsStore,
            useValue: {
              loading: signal(false),
              playersEntities: signal(players),
            },
          },
        ],
      },
    });
    const fixture = TestBed.createComponent(PlayersBoardPageComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('a search without a result offers to clear it (S10.167)', () => {
    const { fixture, el } = render([
      {
        id: 'p1',
        nickname: 'Anna',
        metadata: { bySeason: { '2026': season }, byCareer: season },
      },
    ]);
    const input = el.querySelector<HTMLInputElement>('#q')!;
    input.value = 'nobody';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const state = el.querySelector('sfl-state')!;
    expect(state.textContent).toContain('No players match');
    state.querySelector('button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('sfl-state')).toBeNull();
    expect(el.querySelector('table')?.textContent).toContain('Anna');
  });

  it('no games at all: what will be here and when (S10.167)', () => {
    const { el } = render([]);
    const state = el.querySelector('sfl-state');
    expect(state?.textContent).toContain('No players yet');
    expect(state?.textContent).toContain('The next Saturday is');
  });
});
