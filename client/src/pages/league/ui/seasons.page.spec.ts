import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { FeatureService } from '@shared/ui/kit';
import { type Observable, of, throwError } from 'rxjs';
import { expect, it } from 'vitest';
import { SeasonsPageComponent } from './seasons.page';

/** `cards`: the look of S10.193; without it, the one before. */
const open = (
  cards: boolean,
  names: string[],
  drafts: Observable<unknown> = of([]),
) => {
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
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: FeatureService,
        useValue: {
          isDummy: () => false,
          isOn: (key: string) => key !== 'FF_PUBLIC_SEASONS_CARDS' || cards,
        },
      },
    ],
  });
  TestBed.overrideComponent(SeasonsPageComponent, {
    set: {
      providers: [
        PlayersStatsStore,
        {
          provide: PlayersService,
          useValue: { find: () => of(players), seasonDrafts: () => drafts },
        },
      ],
    },
  });
  const fixture = TestBed.createComponent(SeasonsPageComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
};

it('the card of a season names it by both years (S10.97)', () => {
  const text = open(false, ['Wolf']).textContent;
  expect(text).toContain('Season S26/27');
  expect(text).not.toContain('Season 2027');
});

it('equal points share the first place, in the top and among the winners (S10.177)', () => {
  const el = open(false, ['Wolf', 'Otter']);
  const places = [...el.querySelectorAll('.k-list li b.k-head')]
    .map(b => b.textContent.trim())
    .slice(0, 2);
  expect(places).toEqual(['1', '1']);
  expect(el.querySelector('table tbody')?.textContent).toContain('Otter, Wolf');
});

const plain = (el: Element | null) =>
  el?.textContent.replace(/\s+/g, ' ').trim() ?? '';

it('every season is a card with the best player and the drafts, no made-up records (S10.193)', () => {
  const el = open(
    true,
    ['Wolf', 'Otter'],
    of([{ season: 2027, first: 3, draws: 0, second: 1 }]),
  );
  const card = el.querySelector('sfl-season-card article');
  expect(card?.getAttribute('aria-label')).toBe('Season S26/27');
  expect(plain(card)).toContain('1 point · the same as Wolf');
  expect(plain(card)).toContain('1st draft won 3 draws 0 2nd draft won 1');
  expect(plain(card)).toContain('Otter and Wolf, 1');
  // No games of a kind, no piece of the bar
  expect(card?.querySelectorAll('.bar span').length).toBe(2);
  expect(el.textContent).not.toContain('hall of fame');
  const links = [...el.querySelectorAll('.links a')].map(a =>
    a.getAttribute('href'),
  );
  expect(links).toEqual(['/stats?season=26-27&active=0', '/games?season=2027']);
});

it('without the answer about the drafts the cards stay, only the bar is gone (S10.193)', () => {
  const el = open(
    true,
    ['Wolf'],
    throwError(() => new Error('down')),
  );
  expect(el.querySelectorAll('sfl-season-card').length).toBe(1);
  expect(el.querySelector('.bar')).toBeNull();
});
