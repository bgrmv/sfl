import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter, Router } from '@angular/router';
import { GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import type { MediaAlbum, MediaAlbums, MediaDTO } from '@sfl/schemas';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminMediaPageComponent } from './admin-media.page';
import { MediaAddComponent } from './media-add.component';
import { MediaAlbumFilesComponent } from './media-album.component';
import { MediaBulkComponent } from './media-bulk.component';

const TAG = 'c'.repeat(24);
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
const album = (
  key: string,
  items: MediaDTO[],
  over: Partial<MediaAlbum> = {},
): MediaAlbum => ({
  key,
  gameId: null,
  game: null,
  season: 2026,
  day: null,
  photos: items.length,
  videos: 0,
  hidden: 0,
  untagged: 0,
  ids: items.map(m => m.id),
  items,
  ...over,
});
const ofGame = (items: MediaDTO[], over: Partial<MediaAlbum> = {}) =>
  album('game:g1', items, {
    gameId: 'g1',
    day: '2025-12-13',
    game: {
      id: 'g1',
      number: 3,
      season: 2026,
      status: 'published',
      teams: [
        { id: 't1', name: 'BMW' },
        { id: 't2', name: 'HONDA' },
      ],
      statistics: [
        { playerId: 'p1', teamId: 't1', isCaptain: true },
        { playerId: 'p2', teamId: 't2', isCaptain: true },
      ],
      metadata: {
        scoreFirstDraft: 4,
        scoreSecondDraft: 2,
        captainFirstDraft: 'p1',
      },
    } as MediaAlbum['game'],
    ...over,
  });
const answer = (albums: MediaAlbum[], total = albums.length): MediaAlbums => ({
  total,
  files: albums.reduce((n, a) => n + a.ids.length, 0),
  albums,
});

/** One for the file: Angular keeps the first override of a component inside a component. */
const games = {
  initGamesStore: vi.fn(),
  gamesEntities: signal([
    {
      id: 'g1',
      number: 3,
      season: 2026,
      status: 'published',
      playedAt: new Date('2025-12-13'),
      statistics: [{ playerId: 'p1' }, { playerId: 'p2' }],
    },
  ]),
};

function setup(
  initial: MediaAlbums = answer([]),
  { yes = true, params = {} as Record<string, string> } = {},
) {
  const media = {
    albums: vi.fn<(filter: object) => unknown>(() => of(initial)),
    find: vi.fn<(filter: object) => unknown>(() =>
      of(initial.albums.flatMap(a => a.items)),
    ),
    summary: vi.fn(() =>
      of({
        total: 3,
        published: 2,
        hidden: 1,
        untagged: 3,
        bytes: 5e6,
        limit: 15 * 1024 ** 3,
      }),
    ),
    original: vi.fn<(id: string) => unknown>(() =>
      of(new Blob(['x'], { type: 'image/jpeg' })),
    ),
    update: vi.fn((id: string, input: object) => of(photo(id, input))),
    bulk: vi.fn<(input: object) => unknown>(() => of([])),
    delete: vi.fn<(id: string) => unknown>(() => of(null)),
  };
  games.initGamesStore.mockClear();
  const dialog = vi.fn(() => ({ afterClosed: () => of(yes) }));
  const navigate = vi.fn<
    (to: readonly unknown[], extras?: object) => Promise<boolean>
  >(async () => true);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: MatDialog, useValue: { open: dialog } },
      {
        provide: TagsService,
        useValue: {
          list: () =>
            of([{ id: TAG, label: 'rain', aliases: [], counts: { media: 2 } }]),
        },
      },
    ],
  });
  for (const part of [
    MediaAddComponent,
    MediaAlbumFilesComponent,
    MediaBulkComponent,
  ]) {
    TestBed.overrideComponent(part, {
      set: { providers: [{ provide: GamesStore, useValue: games }] },
    });
  }
  TestBed.overrideComponent(AdminMediaPageComponent, {
    set: {
      providers: [
        { provide: MediaService, useValue: media },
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
  vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
  const fixture = TestBed.createComponent(AdminMediaPageComponent);
  for (const [key, value] of Object.entries(params)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const click = (name: string) => {
    [...el.querySelectorAll<HTMLElement>('button, input[type=checkbox]')]
      .find(
        b =>
          b.getAttribute('aria-label') === name ||
          b.textContent?.replace(/\s+/g, ' ').trim() === name,
      )!
      .click();
    fixture.detectChanges();
  };
  const change = (id: string, value: string) => {
    const box = el.querySelector<HTMLSelectElement>(`#${id}`)!;
    box.value = value;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const text = () => el.textContent!.replace(/\s+/g, ' ');
  const asked = () => navigate.mock.lastCall?.[1];
  return { fixture, el, media, games, dialog, click, change, text, asked };
}

describe('AdminMediaPageComponent', () => {
  it('shows albums of games with the score, and what is of no game (S15.32)', () => {
    const { el, media, text } = setup(
      answer([
        ofGame([photo('a'), photo('b')], { hidden: 1, untagged: 2 }),
        album('day:2025-07-12', [photo('c')], {
          day: '2025-07-12',
          season: 2025,
        }),
        album('unknown', [photo('d')], { season: null }),
      ]),
    );
    expect(media.albums).toHaveBeenCalledExactlyOnceWith({
      sort: 'new',
      limit: 20,
      offset: 0,
    });
    expect(text()).toContain('Game 3 13 December 2025');
    expect(text()).toContain('Team Falcon4Team Viper2');
    expect(text()).toContain('2 photos1 hidden2 without tags');
    expect(text()).toContain('12 July 2025 No game');
    expect(text()).toContain('3 albums · 4 files');
    expect([...el.querySelectorAll('h2')].map(h => h.textContent)).toEqual(
      expect.arrayContaining([
        'Season S25/26',
        'Season S24/25',
        'Year unknown',
      ]),
    );
  });

  it('the filters go to the address, and the address to the question', () => {
    const { change, click, asked, el } = setup();
    change('view-season', '2026');
    expect(asked()).toMatchObject({ queryParams: { season: '2026' } });
    change('view-game', '25-26 3');
    expect(asked()).toMatchObject({
      queryParams: { season: '2026', game: '3' },
    });
    change('view-year', '2019');
    expect(asked()).toMatchObject({
      queryParams: { from: '2019-01-01', to: '2019-12-31' },
    });
    change('view-sort', 'old');
    expect(asked()).toMatchObject({ queryParams: { sort: 'old' } });
    click('Without tags');
    expect(asked()).toMatchObject({ queryParams: { show: 'untagged' } });
    change('view-game', 'rain');
    expect(el.querySelector('#view-game-hint')).not.toBeNull();
    TestBed.resetTestingModule();

    const w = setup(answer([]), {
      params: { season: '2026', tags: TAG, show: 'hidden', of: 'games' },
    });
    expect(w.media.albums).toHaveBeenCalledExactlyOnceWith({
      season: 2026,
      tagIds: [TAG],
      status: 'hidden',
      noGame: false,
      sort: 'new',
      limit: 20,
      offset: 0,
    });
    expect(w.text()).toContain('Nothing found');
    w.click('Remove #rain');
    expect(w.asked()).toMatchObject({
      queryParams: { season: '2026', tags: null },
    });
    w.click('Clear all');
    expect(w.asked()).toMatchObject({
      queryParams: { season: null, tags: null, show: null, of: null },
    });
  });

  it('brings the next albums after those on the screen, none twice', () => {
    const one = ofGame([photo('a')]);
    const two = album('day:2025-07-12', [photo('b')]);
    const { el, media, click } = setup(answer([one], 2));
    media.albums.mockReturnValueOnce(of(answer([one, two], 2)));
    click('Show more');
    expect(media.albums).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 20, offset: 1 }),
    );
    expect(el.querySelectorAll('sfl-media-album')).toHaveLength(2);
    expect(el.textContent).not.toContain('Show more');
  });

  it('an answer to an older choice is dropped; a failure can be asked again', () => {
    const { fixture, media, text, click } = setup();
    const slow = new Subject<MediaAlbums>();
    media.albums.mockReturnValueOnce(slow);
    fixture.componentRef.setInput('season', '2025');
    fixture.detectChanges();
    media.albums.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.componentRef.setInput('season', '2024');
    fixture.detectChanges();
    slow.next(answer([ofGame([photo('a')])]));
    slow.complete();
    fixture.detectChanges();
    expect(text()).toContain('The albums did not load');
    media.albums.mockReturnValueOnce(of(answer([ofGame([photo('a')])])));
    click('Try again');
    expect(text()).toContain('Game 3');
  });

  it('a photo opens its whole album on this photo; closing reads the row again', () => {
    const { el, media, games, click } = setup(
      answer([ofGame([photo('a'), photo('b')])]),
      { params: { show: 'untagged' } },
    );
    click('Open Photo b, Game 3, 13 December 2025');
    expect(media.find).toHaveBeenCalledWith({
      all: true,
      sort: 'old',
      gameId: 'g1',
      limit: 200,
      offset: 0,
    });
    expect(games.initGamesStore).toHaveBeenCalledWith({
      season: 2026,
      number: 3,
    });
    expect(
      el.querySelector('.tile[aria-pressed=true]')?.getAttribute('aria-label'),
    ).toBe('Photo 2, Photo b');
    const before = media.albums.mock.calls.length;
    click('Close Game 3, 13 December 2025');
    expect(el.querySelector('sfl-game-media-strip')).toBeNull();
    expect(media.albums).toHaveBeenCalledTimes(before + 1);
  });

  it('photos without a game have no order and no preview', () => {
    const { el, media, click, text } = setup(
      answer([album('day:2025-07-12', [photo('a')], { day: '2025-07-12' })]),
    );
    click('Open 12 July 2025, No game');
    expect(media.find).toHaveBeenCalledWith(
      expect.objectContaining({
        noGame: true,
        from: '2025-07-12',
        to: '2025-07-12',
      }),
    );
    expect(el.querySelector('.grip')).toBeNull();
    expect(text()).not.toContain('Preview of the game');
    expect(text()).not.toContain('Take out of the game');
    click('Hide');
    expect(media.update).toHaveBeenCalledWith('a', { status: 'hidden' });
  });

  it('an opened file is shown large, its original is saved; YouTube has none (S15.14)', () => {
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const { el, media, click, text } = setup(
      answer([
        ofGame([
          photo('a', { playerIds: ['p1'] }),
          photo('v', { source: 'youtube' }),
        ]),
      ]),
    );
    click('Open Photo a, Game 3, 13 December 2025');
    click('Download the original');
    expect(media.original).toHaveBeenCalledWith('a');
    expect(names).toEqual(['sfl-a.jpg']);
    click('Open large');
    expect(el.querySelector('[data-viewer-people]')?.textContent).toContain(
      'Falcon',
    );
    click('Photo 2, Photo v');
    expect(text()).not.toContain('Download the original');
    vi.restoreAllMocks();
  });

  it('marks a whole album at once: the game, everybody of it, tags, and publishes', () => {
    const { el, fixture, media, click, change, text } = setup(
      answer([album('season:2026', [photo('a'), photo('b')])]),
    );
    click('Choose all files, Day unknown, No game');
    expect(text()).toContain('2 chosen');
    click('Mark…');
    change('bulk-season', '2026');
    change('bulk-game', 'g1');
    click('Everybody of the game (2)');
    const box = el.querySelector<HTMLInputElement>('sfl-tag-input input')!;
    box.value = 'cold day';
    box.dispatchEvent(new Event('input'));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    click('Apply and publish');
    expect(media.bulk).toHaveBeenCalledWith({
      ids: ['a', 'b'],
      gameId: 'g1',
      addPlayerIds: ['p1', 'p2'],
      addTags: ['coldDay'],
      status: 'published',
    });
    expect(el.querySelector('sfl-media-bulk')).toBeNull();
  });

  it('one file is chosen in the opened album; without marks it is only hidden', () => {
    const { media, click } = setup(answer([ofGame([photo('a'), photo('b')])]));
    click('Open Game 3, 13 December 2025');
    click('Choose Photo 1, Photo a');
    click('Mark…');
    click('Fold the marks');
    // The first «Hide» is of the opened photo, the one of the bar is the last
    const bar = [
      ...document.querySelectorAll<HTMLElement>('sfl-media-bulk button'),
    ].find(b => b.textContent?.trim() === 'Hide');
    bar!.click();
    expect(media.bulk).toHaveBeenCalledWith({ ids: ['a'], status: 'hidden' });
  });

  it('no more than 200 are chosen', () => {
    const many = Array.from({ length: 201 }, (_, i) => `m${i}`);
    const { text, click } = setup(
      answer([album('season:2026', [photo('a')], { ids: many })]),
    );
    click('Choose all files, Day unknown, No game');
    expect(text()).toContain('200 chosen');
  });

  it('deletes the chosen only after a yes', () => {
    const list = answer([ofGame([photo('a'), photo('b')])]);
    const all = 'Choose all files, Game 3, 13 December 2025';
    const no = setup(list, { yes: false });
    no.click(all);
    no.click('Delete');
    expect(no.dialog).toHaveBeenCalled();
    expect(no.media.delete).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    const w = setup(list);
    w.click(all);
    w.click('Delete');
    expect(w.media.delete.mock.calls).toEqual([['a'], ['b']]);
  });

  it('new files: the form is behind a button, from an album it knows the game (S15.26)', () => {
    const { el, change, click, text } = setup(answer([ofGame([photo('a')])]));
    expect(el.querySelector('sfl-media-upload')).toBeNull();
    click('Add files');
    expect(text()).not.toContain('by itself');
    change('media-season', '2026');
    expect(text()).toContain('gets the tag #S25/26 by itself');
    change('media-game', 'g1');
    expect(text()).toContain('gets the tags #S25/26 #S25/26-3 by itself');
    click('Close');
    click('Open Game 3, 13 December 2025');
    click('Add files to this game');
    expect(text()).toContain('gets the tags #S25/26 #S25/26-3 by itself');
  });
});
