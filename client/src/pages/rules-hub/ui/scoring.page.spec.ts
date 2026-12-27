import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GameService } from '@entities/game';
import { PlayersService } from '@entities/player';
import { FeatureState } from '@shared/config/feature-state';
import {
  RATING_SYSTEM_KEY,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { NEVER, of, throwError, type Observable } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DETAIL_DECISIONS,
  DETAIL_ISSUES,
  DETAIL_OUTCOMES,
} from '../model/scoring-details';
import { KNOWN_ISSUES, OUTCOME_CASES, SYSTEM_DECISIONS } from './scoring-full';
import { ScoringPageComponent } from './scoring.page';
import { ScoringShortComponent } from './scoring-short';

const CYRILLIC = /[а-яё]/i;
const text = (el: Element | null | undefined) =>
  el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const played = (season: number, number: number) => ({
  id: `${season}-${number}`,
  season,
  number,
  status: 'published',
  teams: [
    { id: 'T1', color: 'YELLOW' },
    { id: 'T2', color: 'RED' },
  ],
  events: [],
  statistics: [
    {
      playerId: 'kris',
      teamId: 'T2',
      goalsByFoot: 2,
      goalsByHead: 0,
      goalsByPenalty: 0,
      goalsByOwn: 0,
      assists: 1,
    },
  ],
});

function render({
  system = 'Ancient' as RatingSystemName,
  off = [] as string[],
  /** The whole page, to see which of its two looks is there. */
  page = false,
  games = (() => of([])) as (season: number) => Observable<unknown>,
  players = of([
    { id: 'kris', displayName: 'Kris', number: 38 },
  ]) as Observable<unknown>,
} = {}) {
  localStorage.setItem(RATING_SYSTEM_KEY, system);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const findPublished = vi.fn(games);
  TestBed.overrideComponent(ScoringShortComponent, {
    set: {
      providers: [
        { provide: GameService, useValue: { findPublished } },
        { provide: PlayersService, useValue: { find: () => players } },
      ],
    },
  });
  TestBed.inject(FeatureState).follow(of({ on: [], off }), 'me');
  // The override reaches a component created by itself, not one inside the page
  const fixture = TestBed.createComponent<unknown>(
    page ? ScoringPageComponent : ScoringShortComponent,
  );
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll('button')].find(b => text(b) === name)!.click();
    fixture.detectChanges();
    TestBed.tick();
  };
  return { fixture, el, click, findPublished };
}

describe('How points work, the short page (S10.196)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.replaceChildren();
  });

  it('keeps the old page while the flag is off', () => {
    const { el, findPublished } = render({
      page: true,
      off: ['FF_PUBLIC_SCORING_SHORT'],
    });
    expect(el.querySelector('sfl-scoring-full')).not.toBeNull();
    expect(el.querySelector('sfl-scoring-short')).toBeNull();
    expect(findPublished).not.toHaveBeenCalled();
  });

  it('is the look of the page while the flag is on', () => {
    const { el } = render({ page: true });
    expect(el.querySelector('sfl-scoring-short')).not.toBeNull();
    expect(el.querySelector('sfl-scoring-full')).toBeNull();
  });

  it('shows five numbers, one example and three answers, all in English', () => {
    const { el } = render();
    expect(
      [...el.querySelectorAll('[data-number]')].map(n => [
        n.getAttribute('data-number'),
        text(n.querySelector('.value')),
      ]),
    ).toEqual([
      ['foot', '+1'],
      ['head', '+2'],
      ['assist', '+1'],
      ['assist-head', '+2'],
      ['own', '0'],
    ]);
    expect(el.querySelectorAll('[data-testid="example"]')).toHaveLength(1);
    expect(el.querySelectorAll('[data-answer]')).toHaveLength(3);
    expect(el.querySelector('[lang="ru"]')).toBeNull();
    expect(text(el)).not.toMatch(CYRILLIC);
  });

  it('counts in the system chosen on the page', () => {
    const { el, click } = render();
    click('Positional');
    expect(text(el.querySelector('[data-number="own"] .value'))).toBe('−1');
    expect(text(el.querySelector('[data-answer="outcomes"]'))).toContain('±4');
  });

  it('takes the example from a published game and links to it', () => {
    const { el } = render({ games: season => of([played(season, 9)]) });
    const example = el.querySelector('[data-testid="example"]')!;
    expect(text(example.querySelector('h2'))).toBe('A real example');
    expect(text(example)).toContain('Kris in game 9');
    expect(text(example.querySelector('.total'))).toBe('3');
    expect(example.querySelector('a')?.getAttribute('href')).toMatch(
      /^\/games\/details\/\d{4}\/9$/,
    );
  });

  it('looks into the season before while the new one has few games', () => {
    let first: number | undefined;
    const { el, findPublished } = render({
      games: season =>
        of(season === (first ??= season) ? [] : [played(season, 50)]),
    });
    expect(findPublished).toHaveBeenCalledTimes(2);
    expect(text(el.querySelector('[data-testid="example"]'))).toContain(
      'game 50',
    );
  });

  it('gives a made-up example, and says so, without games or after an error', () => {
    for (const games of [
      () => of([]),
      () => throwError(() => new Error('offline')),
    ]) {
      const { el } = render({ games });
      const example = el.querySelector('[data-testid="example"]')!;
      expect(text(example.querySelector('h2'))).toBe('An example');
      expect(example.querySelector('a')).toBeNull();
      expect(text(example.querySelector('.total'))).toBe('2');
    }
  });

  it('waits for the games without a wrong example', () => {
    const { el } = render({ games: () => NEVER });
    const example = el.querySelector('[data-testid="example"]')!;
    expect(example.querySelector('.total')).toBeNull();
    expect(text(example)).toContain('Looking for a game');
  });

  it('keeps the details of the organisers closed until they are asked for', () => {
    const { el, click } = render();
    const button = () =>
      el.querySelector<HTMLButtonElement>('[aria-controls="points-details"]')!;
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('sfl-scoring-details')).toBeNull();
    click('Show');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('sfl-scoring-details')).not.toBeNull();
    click('Hide');
    expect(el.querySelector('sfl-scoring-details')).toBeNull();
  });

  it.each([
    ['More about outcomes', 'points-outcomes'],
    ['More about transfers', 'points-halves'],
    ['More about MVP', 'points-mvp'],
  ])('%s opens the details and takes the focus there', (name, id) => {
    const { click } = render();
    click(name);
    expect(document.activeElement?.id).toBe(id);
  });
});

describe('the details for organisers', () => {
  beforeEach(() => document.body.replaceChildren());

  it.each(['Ancient', 'Positional'] as const)(
    'are in English in %s',
    system => {
      const { el, click } = render({ system });
      click('Show');
      expect(text(el.querySelector('sfl-scoring-details'))).not.toMatch(
        CYRILLIC,
      );
    },
  );

  it('lose no decision, difference or case of the old page', () => {
    expect(DETAIL_ISSUES.map(i => [i.id, i.kind]).sort()).toEqual(
      KNOWN_ISSUES.map(i => [i.id, i.mark]).sort(),
    );
    expect(DETAIL_DECISIONS.map(d => d.id)).toEqual(
      SYSTEM_DECISIONS.map(d => d.id),
    );
    const OUTCOME: Record<string, string> = {
      Травма: 'Injured',
      'не публикуется': 'not published',
    };
    expect(
      DETAIL_OUTCOMES.map(c => [c.example, c.ancient, c.positional]),
    ).toEqual(
      OUTCOME_CASES.map(c => [
        c.example,
        OUTCOME[c.ancient] ?? c.ancient,
        OUTCOME[c.positional] ?? c.positional,
      ]),
    );
  });

  it('show the bonus of each role for the game and for a half', () => {
    const { el, click } = render({ system: 'Positional' });
    click('Show');
    const cells = (role: string) =>
      [...el.querySelectorAll(`[data-bonus="${role}"] td`)].map(text);
    expect(cells('GK')).toEqual(['+4', '+0.5', '−4', '+2', '+0.25', '−2']);
    expect(cells('FWD')).toEqual(['+1', '+0.5', '−1', '+0.5', '+0.25', '−0.5']);
  });

  it('show the examples of the spec counted in both systems', () => {
    const { el, click } = render();
    click('Show');
    const cells = (id: string) =>
      [...el.querySelectorAll(`[data-example="${id}"] td`)].map(text).slice(1);
    expect(cells('H-01')).toEqual(['+1', '+2', '+1', '+4', '+2', '+1']);
    // No Positional system before S26/27
    expect(cells('H-13').slice(3)).toEqual(['—', '—', '—']);
  });
});
