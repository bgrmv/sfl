import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { of } from 'rxjs';
import { expect, it } from 'vitest';
import { SeasonsPageComponent } from './seasons.page';

const open = (...names: string[]) => {
  const players = names.map(displayName => ({
    id: displayName,
    displayName,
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
  }));
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.overrideComponent(SeasonsPageComponent, {
    set: {
      providers: [
        PlayersStatsStore,
        { provide: PlayersService, useValue: { find: () => of(players) } },
      ],
    },
  });
  const fixture = TestBed.createComponent(SeasonsPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
};

it('the card of a season names it by both years (S10.97)', () => {
  const text = open('Wolf').textContent;
  expect(text).toContain('Season S26/27');
  expect(text).not.toContain('Season 2027');
});

it('equal points share the first place, in the top and among the winners (S10.177)', () => {
  const el = open('Wolf', 'Otter');
  const places = [...el.querySelectorAll('.k-list li b.k-head')]
    .map(b => b.textContent.trim())
    .slice(0, 2);
  expect(places).toEqual(['1', '1']);
  expect(el.querySelector('table tbody')?.textContent).toContain('Otter, Wolf');
});
