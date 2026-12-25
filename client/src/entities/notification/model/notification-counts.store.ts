import {
  computed,
  type DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Service,
  signal,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import type { NotificationCounts } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { filter, type Subscription } from 'rxjs';
import { NotificationsService } from '../api/notifications.service';

/** The counts are asked again this often while the tab is seen. */
export const POLL_MS = 60_000;

/**
 * How many notifications are unread (S10.159), for the bell and the folders of the page: asked
 * every minute while the tab is seen, when it is seen again and on a move between the pages.
 * A failure keeps the last numbers: nobody asked for them, so nobody is told.
 */
@Service()
export class NotificationCountsStore {
  private readonly api = inject(NotificationsService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly user = inject(AuthService).user;

  private readonly known = signal<NotificationCounts | null>(null);
  readonly counts = this.known.asReadonly();
  readonly total = computed(() => this.known()?.total ?? 0);
  private request: Subscription | null = null;

  constructor() {
    // The numbers of a person are not shown to the next one
    let last = this.user()?.id;
    effect(() => {
      const id = this.user()?.id;
      if (id === last) return;
      last = id;
      this.set(null);
    });
  }

  /** Keeps the counts fresh until the owner, the bell, is gone. */
  watch(owner: DestroyRef) {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      if (this.document.visibilityState === 'hidden') return;
      this.refresh();
      timer = setInterval(() => this.refresh(), POLL_MS);
    };
    this.document.addEventListener('visibilitychange', start);
    // A move starts the minute anew
    const moves = this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(start);
    start();
    owner.onDestroy(() => {
      stop();
      moves.unsubscribe();
      this.document.removeEventListener('visibilitychange', start);
    });
  }

  /** What the server said last wins: an older question on its way is dropped. */
  set(counts: NotificationCounts | null) {
    this.request?.unsubscribe();
    this.known.set(counts);
  }

  private refresh() {
    this.request?.unsubscribe();
    this.request = this.api
      .counts()
      .pipe(toResult())
      .subscribe(result => {
        if (result.ok) this.known.set(result.value);
      });
  }
}
