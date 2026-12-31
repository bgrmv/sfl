import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { MediaService } from '@entities/media';
import { PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import type { MediaDTO, TagDTO } from '@sfl/schemas';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MediaPageComponent } from './media.page';

const photo = (id: string, over: Partial<MediaDTO> = {}): MediaDTO => ({
  id,
  kind: 'photo',
  source: 'upload',
  status: 'published',
  caption: `Photo ${id}`,
  season: 2026,
  takenAt: null,
  gameId: null,
  playerIds: [],
  tagIds: [],
  variants: [{ size: 320, width: 320, height: 240 }],
  videoId: null,
  createdAt: null,
  ...over,
});

const page = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => photo(String(from + i)));
const RAIN: TagDTO = {
  id: 't1',
  label: 'rain',
  slug: 'rain',
  aliases: [],
  description: '',
  counts: { games: 0, players: 0, media: 3 },
};
const FOLDERS = [
  {
    season: 2026,
    total: 5,
    noGame: 2,
    games: [{ gameId: 'g1', number: 3, total: 3 }],
  },
  { season: null, total: 1, noGame: 1, games: [] },
];

function setup(
  params: Record<string, string> = {},
  find = vi.fn<(filter: object) => Observable<MediaDTO[]>>(() =>
    of([photo('a')]),
  ),
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: TagsService, useValue: { list: () => of([RAIN]) } },
    ],
  });
  TestBed.overrideComponent(MediaPageComponent, {
    set: {
      providers: [
        {
          provide: MediaService,
          useValue: { find, folders: () => of(FOLDERS) },
        },
        {
          provide: PlayersStore,
          useValue: {
            playersEntities: signal([
              { id: 'p1', displayName: 'Falcon' },
              { id: 'p2', displayName: 'Viper' },
            ]),
          },
        },
      ],
    },
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const fixture = TestBed.createComponent(MediaPageComponent);
  for (const [k, v] of Object.entries(params))
    fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.replace(/\s+/g, ' ').trim() === text,
    )!;
  const params$ = () =>
    navigate.mock.calls.at(-1)![1]!.queryParams as Record<string, unknown>;
  return { fixture, el, find, button, params: params$ };
}

describe('the album', () => {
  it('without a choice asks for the newest and shows the seasons as folders', () => {
    const { el, find, button } = setup();
    expect(find).toHaveBeenCalledWith({ sort: 'new', limit: 25, offset: 0 });
    expect(button('S25/26 · 5')).toBeDefined();
    expect(button('Year unknown · 1')).toBeDefined();
    expect(el.querySelector('[data-games]')).toBeNull();
  });

  it('a season opens its games; the choice goes to the address', () => {
    const w = setup();
    w.button('S25/26 · 5').click();
    expect(w.params()).toMatchObject({ season: '2026', game: null });

    w.fixture.componentRef.setInput('season', '2026');
    w.fixture.detectChanges();
    expect(w.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ season: 2026 }),
    );
    w.button('Game 3 · 3').click();
    expect(w.params()).toMatchObject({ season: '2026', game: 'g1' });
    w.button('No game · 2').click();
    expect(w.params()).toMatchObject({ game: 'none' });
  });

  it('inside a season the photos stand by games', () => {
    const { el } = setup(
      { season: '2026' },
      vi.fn(() => of([photo('a', { gameId: 'g1' }), photo('b')])),
    );
    expect(
      [...el.querySelectorAll('h2')].map(h => h.textContent?.trim()),
    ).toEqual(expect.arrayContaining(['Game 3', 'No game']));
  });

  it('players and tags of the address become chips; Backspace takes the last away', () => {
    const w = setup({ players: 'p1', tags: 'rain', match: 'any' });
    expect(w.find).toHaveBeenCalledWith(
      expect.objectContaining({
        playerIds: ['p1'],
        tagIds: ['t1'],
        match: 'any',
      }),
    );
    const chips = [...w.el.querySelectorAll('[aria-label^="Remove "]')];
    expect(chips.map(c => c.getAttribute('aria-label'))).toEqual([
      'Remove Falcon',
      'Remove #rain',
    ]);
    w.el
      .querySelector('[role=combobox]')!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }),
      );
    expect(w.params()).toMatchObject({ players: 'p1', tags: null });
  });

  it('the season and the game are two chips: the game goes alone, the season takes it along (S15.34)', () => {
    const w = setup({ season: '2026', game: 'g1' });
    const chips = () => [
      ...w.el.querySelectorAll<HTMLElement>('[aria-label^="Remove "]'),
    ];
    const names = () => chips().map(c => c.getAttribute('aria-label'));
    expect(names()).toEqual(['Remove #S25/26', 'Remove #S25/26-3']);
    chips()[1].click();
    expect(w.params()).toMatchObject({ season: '2026', game: null });
    chips()[0].click();
    expect(w.params()).toMatchObject({ season: null, game: null });
    w.fixture.componentRef.setInput('game', undefined);
    w.fixture.detectChanges();
    expect(names()).toEqual(['Remove #S25/26']);
  });

  it('finds a game by its tag however it is written (S15.26)', () => {
    const w = setup();
    const box = w.el.querySelector<HTMLInputElement>('[role=combobox]')!;
    for (const text of ['S25/26-3', '25-26 3', '2026-3']) {
      box.dispatchEvent(new Event('focus'));
      box.value = text;
      box.dispatchEvent(new Event('input'));
      w.fixture.detectChanges();
      const found = [...w.el.querySelectorAll('[role=option]')];
      expect(found, text).toHaveLength(1);
      expect(found[0].textContent).toContain('Game 3, S25/26');
    }
  });

  it('offers who else is on the photos found', () => {
    const w = setup(
      { players: 'p1' },
      vi.fn(() => of([photo('a', { playerIds: ['p1', 'p2'] })])),
    );
    w.button('Viper').click();
    expect(w.params()).toMatchObject({ players: 'p1,p2' });
  });

  it('a tag nobody knows finds nothing and does not ask for everything', () => {
    const { el, find } = setup({ tags: 'nope' });
    expect(find).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Nothing found');
  });

  it('a link to a photo far down the album opens it', () => {
    const find = vi.fn((q: { id?: string }) =>
      of(q.id ? [photo('far')] : page(1, 25)),
    );
    const w = setup({ open: 'far' }, find);
    w.fixture.detectChanges();
    expect(find).toHaveBeenLastCalledWith({ id: 'far' });
    expect(w.el.textContent).toContain('From the link');
    expect(w.el.querySelector('sfl-media-viewer')).not.toBeNull();
  });

  it('a link to a photo that is already there asks for nothing more', () => {
    const find = vi.fn(() => of([photo('a')]));
    const w = setup({ open: 'a' }, find);
    expect(find).toHaveBeenCalledTimes(1);
    expect(w.el.textContent).not.toContain('From the link');
  });

  it('exactly one page: there is nothing more to show', () => {
    const w = setup(
      {},
      vi.fn(() => of(page(1, 24))),
    );
    expect(w.el.querySelectorAll('figure')).toHaveLength(24);
    expect(w.button('Show more')).toBeUndefined();
  });

  it('a full page offers more, the next one is added', () => {
    const find = vi
      .fn()
      .mockReturnValueOnce(of(page(1, 25)))
      .mockReturnValueOnce(of(page(25, 2)));
    const w = setup({}, find);
    w.button('Show more').click();
    w.fixture.detectChanges();
    expect(find).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 24 }),
    );
    expect(w.el.querySelectorAll('figure')).toHaveLength(26);
    expect(w.button('Show more')).toBeUndefined();
  });

  it('a late answer to an older choice is dropped; a failure can be tried again', () => {
    const slow = new Subject<MediaDTO[]>();
    const find = vi
      .fn()
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(
        throwError(() => ({ status: 500, code: 'X', message: 'Down' })),
      )
      .mockReturnValue(of([photo('z')]));
    const w = setup({}, find);
    w.fixture.componentRef.setInput('season', '2026');
    w.fixture.detectChanges();
    slow.next([photo('old')]);
    w.fixture.detectChanges();
    expect(w.el.querySelectorAll('figure')).toHaveLength(0);
    w.button('Try again').click();
    w.fixture.detectChanges();
    expect(w.el.querySelectorAll('figure')).toHaveLength(1);
  });
});
