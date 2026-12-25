import { computed, inject, Service, signal } from '@angular/core';
import type { Features } from '@sfl/schemas';
import type { Observable, Subscription } from 'rxjs';
import {
  FEATURE_FLAGS,
  type FeatureFlag,
  type FeatureKey,
} from './feature-flags';

/** The site does not wait for the flags longer than this: it opens as built. */
const WAIT_MS = 3000;

const NOTHING_MOVED: Features = { on: [], off: [] };

/**
 * The flags in force (ADR 0038): what the database says for the role of the person
 * (`GET /features`), and the values of the build until it answers. The answer
 * comes from `AuthService` at every change of the person.
 */
@Service()
export class FeatureState {
  private readonly build = inject(FEATURE_FLAGS);
  private readonly moved = signal(NOTHING_MOVED, {
    equal: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  });

  readonly flags = computed((): Record<FeatureKey, FeatureFlag> => {
    const { on, off } = this.moved();
    const flags = { ...this.build };
    for (const [keys, enabled] of [
      [on, true],
      [off, false],
    ] as const) {
      for (const key of keys as FeatureKey[]) {
        // A flag that this build does not have any more is skipped
        if (flags[key]) flags[key] = { ...flags[key], enabled };
      }
    }
    return flags;
  });

  #ready: Promise<void> = Promise.resolve();
  #request?: Subscription;
  #who?: string;

  /** Resolves when the flags of the current person are known: guards wait for it. */
  ready(): Promise<void> {
    return this.#ready;
  }

  /**
   * Takes the flags from the answer about the person `who`; an earlier question is
   * dropped. A failure keeps the flags of the same person, another one starts
   * from the build.
   */
  follow(request: Observable<Features>, who: string): void {
    this.#request?.unsubscribe();
    const samePerson = this.#who === who;
    this.#who = who;
    this.#ready = new Promise(resolve => {
      const timer = setTimeout(resolve, WAIT_MS);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      this.#request = request.subscribe({
        next: answer => {
          this.moved.set(answer);
          done();
        },
        error: () => {
          if (!samePerson) this.moved.set(NOTHING_MOVED);
          done();
        },
      });
    });
  }
}
