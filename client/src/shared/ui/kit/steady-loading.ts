import {
  DestroyRef,
  type Signal,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

/** How long a skeleton stays at least, once shown (owner 2026-12-19). */
export const MIN_LOADING_MS = 1000;

/**
 * A loading flag that does not blink: it turns on with the source and stays on for at
 * least `minMs`, even if the answer came sooner, so a quick answer does not jerk the page
 * from the table to the skeleton and back. Call it in an injection context.
 */
export function steadyLoading(
  source: Signal<boolean>,
  minMs = MIN_LOADING_MS,
): Signal<boolean> {
  const shown = signal(untracked(source));
  let since = shown() ? Date.now() : 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  effect(() => {
    const loading = source();
    untracked(() => {
      clearTimeout(timer);
      if (loading) {
        if (!shown()) since = Date.now();
        shown.set(true);
        return;
      }
      const left = minMs - (Date.now() - since);
      if (left <= 0) shown.set(false);
      else timer = setTimeout(() => shown.set(false), left);
    });
  });
  inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  return shown.asReadonly();
}
