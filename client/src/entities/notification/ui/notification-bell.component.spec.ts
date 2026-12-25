import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { NotificationCounts } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { of, throwError, type Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsService } from '../api/notifications.service';
import {
  NotificationCountsStore,
  POLL_MS,
} from '../model/notification-counts.store';
import { NotificationBellComponent } from './notification-bell.component';

const counts = (total: number): NotificationCounts => ({
  total,
  folders: { waiting: total, questions: 0, changes: 0, published: 0 },
});

describe('the bell of the notifications (S10.159)', () => {
  const ask = vi.fn<() => Observable<NotificationCounts>>();
  const user = signal<{ id: string } | null>({ id: 'me' });
  let visibility: DocumentVisibilityState;

  beforeEach(() => {
    vi.useFakeTimers();
    ask.mockReset().mockReturnValue(of(counts(3)));
    user.set({ id: 'me' });
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
      () => visibility,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: NotificationsService, useValue: { counts: ask } },
        { provide: AuthService, useValue: { user } },
      ],
    });
    const fixture = TestBed.createComponent(NotificationBellComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      link: () => el.querySelector('a')!,
      badge: () => {
        fixture.detectChanges();
        return el.querySelector('.count')?.textContent?.trim();
      },
      see: (state: DocumentVisibilityState) => {
        visibility = state;
        document.dispatchEvent(new Event('visibilitychange'));
      },
    };
  }

  it('is a link with the number in its name; the badge is only for the eyes', () => {
    const { link, badge } = setup();
    expect(link().getAttribute('href')).toBe('/notifications');
    expect(link().getAttribute('aria-label')).toBe('Notifications, 3 unread');
    expect(badge()).toBe('3');
    expect(link().querySelector('.count')!.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(link().closest('[aria-live], [role=status]')).toBeNull();
  });

  it.each([
    [0, undefined, 'Notifications'],
    [99, '99', 'Notifications, 99 unread'],
    [100, '99+', 'Notifications, 100 unread'],
  ])('%s unread: the badge %s', (total, shown, name) => {
    ask.mockReturnValue(of(counts(total)));
    const { link, badge } = setup();
    expect(badge()).toBe(shown);
    expect(link().getAttribute('aria-label')).toBe(name);
  });

  it('asks every minute, not in a hidden tab, and at once when it is seen again', () => {
    const { see, fixture } = setup();
    expect(ask).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(POLL_MS);
    expect(ask).toHaveBeenCalledTimes(2);

    see('hidden');
    vi.advanceTimersByTime(POLL_MS * 5);
    expect(ask).toHaveBeenCalledTimes(2);

    see('visible');
    expect(ask).toHaveBeenCalledTimes(3);
    fixture.destroy();
    vi.advanceTimersByTime(POLL_MS * 5);
    see('visible');
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('asks on a move between the pages', async () => {
    setup();
    await TestBed.inject(Router).navigateByUrl('/games');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('keeps the last number when the server does not answer', () => {
    const { badge } = setup();
    ask.mockReturnValue(throwError(() => new Error('down')));
    vi.advanceTimersByTime(POLL_MS);
    expect(badge()).toBe('3');
  });

  it('forgets the numbers of a person who signed out', () => {
    const { fixture } = setup();
    user.set(null);
    fixture.detectChanges();
    expect(TestBed.inject(NotificationCountsStore).counts()).toBeNull();
  });
});
