import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { of } from 'rxjs';
import { expect, it } from 'vitest';
import { SeasonsPageComponent } from './seasons.page';

it('the card of a season names it by both years (S10.97)', () => {
  const player = {
    id: 'a',
    nickname: 'Wolf',
    active: true,
    mainRole: null,
    metadata: {
      bySeason: {
        2027: {
          totalGames: 1,
          gamesIds: ['g1'],
          gamesResults: [],
          ancientRatingSystem: { plusMinus: 0, totalPoints: 1 },
        },
      },
    },
  };
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(SeasonsPageComponent, {
    set: {
      providers: [
        PlayersStatsStore,
        { provide: PlayersService, useValue: { find: () => of([player]) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(SeasonsPageComponent);
  fixture.detectChanges();

  const text = (fixture.nativeElement as HTMLElement).textContent;
  expect(text).toContain('Season S26/27');
  expect(text).not.toContain('Season 2027');
});
