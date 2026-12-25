import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  NotificationCountsStore,
  NotificationsService,
} from '@entities/notification';
import type {
  NotificationCounts,
  NotificationDTO,
  NotificationPage,
} from '@sfl/schemas';
import { NEVER, of, throwError, type Observable } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsPageComponent } from './notifications.page';

const counts = (questions: number, changes = 0): NotificationCounts => ({
  total: questions + changes,
  folders: { waiting: 0, questions, changes, published: 0 },
});
const line = (
  id: string,
  over: Partial<NotificationDTO> = {},
): NotificationDTO => ({
  id,
  kind: 'question',
  game: { id: `g${id}`, number: Number(id), season: 2026 },
  by: 'Ivan',
  count: 1,
  at: `2026-12-25T10:00:0${id}.000Z`,
  read: false,
  ...over,
});

describe('the page of the notifications (S10.159)', () => {
  const api = {
    list: vi.fn<(...a: unknown[]) => Observable<NotificationPage>>(),
    counts: vi.fn<() => Observable<NotificationCounts>>(),
    read: vi.fn<(id: string) => Observable<NotificationCounts>>(),
    readAll: vi.fn<(input: object) => Observable<NotificationCounts>>(),
  };
  const store = {
    counts: signal<NotificationCounts | null>(null),
    set: (c: NotificationCounts | null) => store.counts.set(c),
  };

  beforeEach(() => {
    store.counts.set(null);
    api.list
      .mockReset()
      .mockReturnValue(
        of({ items: [line('2'), line('1', { read: true })], next: null }),
      );
    api.counts.mockReset().mockReturnValue(of(counts(1, 4)));
    api.read.mockReset().mockReturnValue(of(counts(0, 4)));
    api.readAll.mockReset().mockReturnValue(of(counts(0, 4)));
  });

  async function open(url = '/notifications') {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'notifications', component: NotificationsPageComponent },
          { path: '**', children: [] },
        ]),
        { provide: NotificationsService, useValue: api },
        { provide: NotificationCountsStore, useValue: store },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const el = harness.routeNativeElement!;
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s);
    return {
      harness,
      el,
      q,
      lines: () => [...el.querySelectorAll<HTMLAnchorElement>('a.line')],
      click: (s: string) => {
        q(s)!.click();
        harness.detectChanges();
      },
    };
  }
  const words = (el: Element | null) =>
    el?.textContent?.replace(/\s+/g, ' ').trim();

  it('the folders are links with their unread; the folder of the address is the current one', async () => {
    const { q, el, harness } = await open('/notifications?folder=questions');
    expect(api.list).toHaveBeenCalledWith('questions');
    expect([...el.querySelectorAll('[data-folder]')].map(words)).toEqual([
      'All 5 , 5 unread',
      'Waiting for me',
      'Questions 1 , 1 unread',
      'Changes 4 , 4 unread',
      'Published',
    ]);
    expect(words(q('[aria-current=page]'))).toContain('Questions');
    expect(q('[data-folder=changes]')!.getAttribute('href')).toBe(
      '/notifications?folder=changes',
    );

    await harness.navigateByUrl('/notifications?folder=nonsense');
    expect(api.list).toHaveBeenLastCalledWith(null);
    expect(words(q('[aria-current=page]'))).toContain('All');
  });

  it('an unread line says so in words, opens the game and becomes read', async () => {
    const { lines, click } = await open();
    const [unread, read] = lines();
    expect(words(unread)).toMatch(/^Unread: Game 2 has a question/);
    expect(words(read)).toMatch(/^Game 1 /);
    expect(unread.getAttribute('href')).toBe(
      '/admin/wizard/2026/2?check=questions',
    );

    click('a.line.unread');
    expect(api.read).toHaveBeenCalledWith('2');
    expect(store.counts()).toEqual(counts(0, 4));
    read.click();
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it('mark all as read: this folder, up to the newest line shown', async () => {
    const { q, click, lines } = await open('/notifications?folder=questions');
    click('[data-read-all]');
    expect(api.readAll).toHaveBeenCalledWith({
      folder: 'questions',
      until: '2026-12-25T10:00:02.000Z',
    });
    expect(lines().some(l => l.classList.contains('unread'))).toBe(false);
    expect(q<HTMLButtonElement>('[data-read-all]')!.disabled).toBe(true);
  });

  it('the next portion goes under the list, a line that moved up is not repeated', async () => {
    api.list.mockReturnValueOnce(of({ items: [line('3')], next: 'cursor' }));
    const { q, click, lines } = await open();
    api.list.mockReturnValueOnce(
      of({ items: [line('3'), line('2')], next: null }),
    );
    click('[data-more]');
    expect(api.list).toHaveBeenLastCalledWith(null, 'cursor');
    expect(lines()).toHaveLength(2);
    expect(q('[data-more]')).toBeNull();
  });

  it('something new while the page is open: the list waits for the person', async () => {
    const { q, click, harness, lines } = await open();
    expect(q('[data-new]')).toBeNull();
    store.set(counts(2, 4));
    harness.detectChanges();
    expect(lines()).toHaveLength(2);
    api.list.mockReturnValue(
      of({ items: [line('3'), line('2'), line('1')], next: null }),
    );
    api.counts.mockReturnValue(of(counts(2, 4)));
    click('[data-new]');
    expect(lines()).toHaveLength(3);
    expect(q('[data-new]')).toBeNull();
  });

  it('loading, an error with a second try, an empty folder', async () => {
    api.list.mockReturnValueOnce(NEVER);
    const { el, harness, q, lines } = await open();
    expect(q('sfl-state')).not.toBeNull();
    expect(lines()).toHaveLength(0);

    api.list.mockReturnValueOnce(throwError(() => new Error('down')));
    await harness.navigateByUrl('/notifications?folder=changes');
    expect(words(el)).toContain('The notifications did not load');

    api.list.mockReturnValueOnce(of({ items: [], next: null }));
    [...el.querySelectorAll('button')]
      .find(b => words(b) === 'Try again')!
      .click();
    harness.detectChanges();
    expect(words(el)).toContain('Nothing here');
  });
});
