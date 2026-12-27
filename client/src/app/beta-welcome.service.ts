import { computed, inject, Injectable, signal } from '@angular/core';
import { FeatureState } from '@shared/config/feature-state';

const SEEN_KEY = 'sfl.beta-welcome.seen';

/** The person came here to do something: the window waits for the next page. */
const BUSY = ['admin', 'sign-in', 'register', 'connect', 'connected'];

/**
 * When the welcome window is due (S10.173): once in a browser, for a guest and for a
 * signed-in person. In the first bundle; the window itself loads only when it is due.
 */
@Injectable({ providedIn: 'root' })
export class BetaWelcomeService {
  private readonly features = inject(FeatureState);
  private readonly seen = signal(read());
  /** Until the server says what the owner switched off, the window would only flash. */
  private readonly flagsKnown = signal(false);
  private readonly due = computed(
    () =>
      this.flagsKnown() &&
      !this.seen() &&
      this.features.flags().FF_PUBLIC_SHELL_BETA_WELCOME.enabled,
  );

  constructor() {
    void this.features.ready().then(() => this.flagsKnown.set(true));
  }

  /** Reads signals. The empty address is the router before its first page. */
  isDueOn(url: string): boolean {
    const page = url.split(/[?#]/)[0].split('/')[1];
    return !!page && !BUSY.includes(page) && this.due();
  }

  markSeen(): void {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // storage is blocked: the window comes back on the next visit, nothing breaks
    }
    this.seen.set(true);
  }
}

function read(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return false;
  }
}
