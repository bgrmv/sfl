import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import type { TagDTO, TagPageDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TagMapPageComponent } from './tag-map.page';
import { TagPageComponent } from './tag.page';

const tag = (label: string, games = 1, players = 0): TagDTO => ({
  id: label,
  label,
  slug: label.toLowerCase(),
  aliases: [],
  description: '',
  counts: { games, players, media: 0 },
});
const game = (number: number) => ({
  id: `g${number}`,
  number,
  season: 2026,
  playedAt: '2026-01-10T00:00:00.000Z',
  teams: [
    { name: 'BMW', color: 'YELLOW', goals: 5 },
    { name: 'HONDA', color: 'RED', goals: null },
  ],
});
const failure = (status: number) =>
  throwError(() => ({ status, code: 'INTERNAL_ERROR', message: 'x' }));

function setup<T>(component: new () => T, api: object, inputs: object = {}) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: { list: () => of([]), ...api } },
    ],
  });
  TestBed.overrideComponent(TagPageComponent, {
    set: {
      providers: [
        { provide: PlayersStore, useValue: { playersEntities: () => [] } },
      ],
    },
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const fixture = TestBed.createComponent(component);
  for (const [k, v] of Object.entries(inputs))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (text: string) => {
    [...el.querySelectorAll('button')]
      .find(b => b.textContent?.trim() === text)!
      .click();
    fixture.detectChanges();
  };
  return { fixture, el, navigate, click };
}

describe('the map of the tags', () => {
  const chips = (el: HTMLElement) =>
    [...el.querySelectorAll('a.chip')].map(a => a.getAttribute('aria-label'));

  it('every chip is a link with its numbers in words; the most used is the largest', () => {
    const { el } = setup(TagMapPageComponent, {
      list: () => of([tag('rain', 1), tag('comeback', 10, 2)]),
    });
    expect(chips(el)).toEqual([
      'comeback: 10 games, 2 players, 0 photos',
      'rain: 1 games, 0 players, 0 photos',
    ]);
    const [first, second] = el.querySelectorAll('a.chip');
    expect(first.getAttribute('href')).toBe('/tags/comeback');
    expect(first.className).toContain('s4');
    expect(second.className).toContain('s1');
  });

  it('counts by a kind, finds by a word and says when nothing is found', () => {
    const { el, fixture, click } = setup(TagMapPageComponent, {
      list: () => of([tag('rain'), tag('founder', 0, 3)]),
    });
    click('Players');
    expect(chips(el)).toHaveLength(1);

    const find = el.querySelector('input')!;
    find.value = 'nothing';
    find.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).toContain('No tag found');
  });

  it('a failure can be tried again', () => {
    const list = vi
      .fn()
      .mockReturnValueOnce(failure(500))
      .mockReturnValue(of([tag('rain')]));
    const { el, click } = setup(TagMapPageComponent, { list });
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    click('Try again');
    expect(chips(el)).toHaveLength(1);
  });
});

describe('the page of a tag', () => {
  const answer = (over: Partial<TagPageDTO> = {}): TagPageDTO => ({
    tag: tag('rain'),
    games: [game(1)],
    players: [],
    media: [],
    ...over,
  });

  it('shows the groups that have something, an unknown score as a dash', () => {
    const { el } = setup(
      TagPageComponent,
      { page: () => of(answer()) },
      { slug: 'rain' },
    );
    expect(el.querySelector('h1')?.textContent).toContain('#rain');
    const row = el.querySelector('[data-tag-games] li')!;
    expect(row.querySelector('a')?.getAttribute('href')).toBe(
      '/games/details/2026/1',
    );
    expect(row.textContent?.replace(/\s+/g, ' ')).toContain('BMW 5 : – HONDA');
    expect(el.textContent).not.toContain('Players ·');
    expect(el.textContent).not.toContain('Photos ·');
  });

  it('a long group opens by a button', () => {
    const games = Array.from({ length: 15 }, (_, i) => game(i + 1));
    const { el, click } = setup(
      TagPageComponent,
      { page: () => of(answer({ games })) },
      { slug: 'rain' },
    );
    const rows = () => el.querySelectorAll('[data-tag-games] li').length;
    expect(rows()).toBe(12);
    click('Show all 15 games');
    expect(rows()).toBe(15);
  });

  it('an alias moves to the address of its tag and is not asked for twice', () => {
    const page = vi.fn(() => of(answer()));
    const { fixture, navigate } = setup(
      TagPageComponent,
      { page },
      { slug: 'wet' },
    );
    expect(navigate).toHaveBeenCalledWith(['/tags', 'rain'], {
      replaceUrl: true,
    });
    fixture.componentRef.setInput('slug', 'rain');
    fixture.detectChanges();
    expect(page).toHaveBeenCalledTimes(1);
  });

  it('an unknown tag is not an error of the site', () => {
    const { el } = setup(
      TagPageComponent,
      { page: () => failure(404) },
      { slug: 'nope' },
    );
    expect(el.textContent).toContain('There is no such tag');
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });
});
