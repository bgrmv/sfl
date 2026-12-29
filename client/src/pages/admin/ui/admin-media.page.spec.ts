import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import type { MediaDTO } from '@sfl/schemas';
import { type Observable, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminMediaPageComponent } from './admin-media.page';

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

function setup(initial: MediaDTO[] = [], yes = true) {
  const media = {
    find: vi.fn<(filter: object) => unknown>(() => of(initial)),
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
    upload: vi.fn(),
    original: vi.fn<(id: string) => unknown>(() =>
      of(new Blob(['x'], { type: 'image/jpeg' })),
    ),
    update: vi.fn((id: string, input: object): Observable<MediaDTO> =>
      of(photo(id, input)),
    ),
    bulk: vi.fn<(input: object) => unknown>(() => of(initial)),
    delete: vi.fn<(id: string) => unknown>(() => of(null)),
  };
  const open = vi.fn(() => ({ afterClosed: () => of(yes) }));
  TestBed.configureTestingModule({
    providers: [
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: MatDialog, useValue: { open } },
      { provide: TagsService, useValue: { list: () => of([]) } },
    ],
  });
  TestBed.overrideComponent(AdminMediaPageComponent, {
    set: {
      providers: [
        { provide: MediaService, useValue: media },
        {
          provide: GamesStore,
          useValue: {
            initGamesStore: vi.fn(),
            gamesEntities: signal([
              {
                id: 'g1',
                number: 3,
                season: 2026,
                status: 'published',
                statistics: [{ playerId: 'p1' }, { playerId: 'p2' }],
              },
            ]),
          },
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
  const fixture = TestBed.createComponent(AdminMediaPageComponent);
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
  const change = (id: string, value: string, type = 'change') => {
    const box = el.querySelector<HTMLSelectElement>(`#${id}`)!;
    box.value = value;
    box.dispatchEvent(new Event(type));
    fixture.detectChanges();
  };
  return { fixture, el, media, open, click, change };
}

describe('AdminMediaPageComponent', () => {
  it('lists every file, hidden too, with its links and the summary', () => {
    const { el, media } = setup([
      photo('a', { gameId: 'g1', gameNumber: 3, playerIds: ['p1'] }),
      photo('b', { status: 'hidden', season: null }),
    ]);
    expect(media.find).toHaveBeenCalledWith(
      expect.objectContaining({ all: true }),
    );
    expect(el.textContent).toContain('#S25/26-3 · Falcon');
    expect(el.textContent).toContain('Year unknown · No game');
    expect(el.textContent).toContain('3 without tags');
    expect(el.querySelectorAll('sfl-badge')).toHaveLength(1);
  });

  it('finds the files of a season and a game as people write them (S15.26)', () => {
    const { el, media, click, change } = setup([photo('a')]);
    const find = (text: string) => {
      change('media-find', text, 'input');
      click('Find');
    };
    find('25-26 3');
    expect(media.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ all: true, season: 2026, gameNumber: 3 }),
    );
    expect(el.textContent).toContain('Shown: #S25/26-3');
    find('3');
    expect(media.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ season: undefined, gameNumber: 3 }),
    );
    expect(el.textContent).toContain('game 3 of every season');
    const asked = media.find.mock.calls.length;
    find('rain');
    expect(media.find).toHaveBeenCalledTimes(asked);
    expect(el.textContent).toContain('Write a season, a game or both');
    click('Show all');
    expect(media.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ season: undefined, gameNumber: undefined }),
    );
  });

  it('tells the tag new files will get (S15.26)', () => {
    const { el, change } = setup();
    expect(el.textContent).not.toContain('gets the tag');
    change('media-season', '2026');
    expect(el.textContent).toContain('gets the tag #S25/26 by itself');
    change('media-game', 'g1');
    expect(el.textContent).toContain('gets the tag #S25/26-3 by itself');
  });

  it('the queue of what has no tags', () => {
    const { media, click } = setup();
    click('Untagged');
    expect(media.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ untagged: true }),
    );
  });

  it('marks many at once: the game, everybody of it, tags, and publishes', () => {
    const { el, fixture, media, click, change } = setup([
      photo('a'),
      photo('b'),
    ]);
    click('Choose Photo a');
    click('Choose Photo b');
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
  });

  it('adds several players without opening the list again (S10.83)', () => {
    const { el, fixture, media, click } = setup([photo('a')]);
    click('Choose Photo a');
    el.querySelector('input[role=combobox]')!.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    for (const name of ['Falcon', 'Viper']) {
      [...el.querySelectorAll<HTMLElement>('[role=option]')]
        .find(o => o.textContent?.includes(name))!
        .click();
      fixture.detectChanges();
    }
    click('Remove Falcon');
    click('Apply and publish');
    expect(media.bulk).toHaveBeenCalledWith(
      expect.objectContaining({ ids: ['a'], addPlayerIds: ['p2'] }),
    );
  });

  it('without a choice only hides', () => {
    const { media, click } = setup([photo('a')]);
    click('Choose Photo a');
    click('Hide');
    expect(media.bulk).toHaveBeenCalledWith({ ids: ['a'], status: 'hidden' });
  });

  it('deletes the chosen only after a yes', () => {
    const no = setup([photo('a')], false);
    no.click('Choose Photo a');
    no.click('Delete');
    expect(no.open).toHaveBeenCalled();
    expect(no.media.delete).not.toHaveBeenCalled();
    TestBed.resetTestingModule();

    const w = setup([photo('a'), photo('b')]);
    w.click('Choose Photo a');
    w.click('Choose Photo b');
    w.click('Delete');
    expect(w.media.delete.mock.calls).toEqual([['a'], ['b']]);
  });

  it('gives the original of an uploaded file, a video has none (S15.14)', () => {
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const w = setup([photo('a'), photo('v', { source: 'youtube' })]);
    const buttons = [
      ...w.el.querySelectorAll<HTMLButtonElement>(
        '[aria-label^="Download the original"]',
      ),
    ];
    expect(buttons).toHaveLength(1);
    buttons[0].click();
    expect(w.media.original).toHaveBeenCalledWith('a');
    expect(names).toEqual(['sfl-a.jpg']);
    vi.restoreAllMocks();
  });

  it('the preview of a game: one at a time, a refusal takes the mark back (S15.21)', () => {
    const { el, fixture, media } = setup([
      photo('a', { gameId: 'g1', cover: true }),
      photo('b', { gameId: 'g1' }),
      photo('c', { gameId: 'g1', status: 'hidden' }),
      photo('d'),
    ]);
    const boxes = () => [
      ...el.querySelectorAll<HTMLInputElement>('[aria-label^="Preview"]'),
    ];
    const marks = () => boxes().map(b => b.checked);
    // Neither a hidden photo nor one without a game
    expect(marks()).toEqual([true, false]);
    const answer = new Subject<MediaDTO>();
    media.update.mockReturnValueOnce(answer);
    boxes()[1].click();
    fixture.detectChanges();
    expect(media.update).toHaveBeenCalledWith('b', { cover: true });
    expect(marks()).toEqual([false, true]);
    answer.error(new Error('offline'));
    fixture.detectChanges();
    expect(marks()).toEqual([true, false]);
    boxes()[0].click();
    fixture.detectChanges();
    expect(media.update).toHaveBeenLastCalledWith('a', { cover: false });
    expect(marks()).toEqual([false, false]);
  });

  it('saves a changed caption at once', () => {
    const { el, media } = setup([photo('a')]);
    const input = el.querySelector<HTMLInputElement>('li input[type=text]')!;
    input.value = ' Fresh ';
    input.dispatchEvent(new Event('change'));
    expect(media.update).toHaveBeenCalledWith('a', { caption: 'Fresh' });
  });
});
