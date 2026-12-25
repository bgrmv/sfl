import { preloadNotifier } from '@shared/store/inject-notifier';
import { beforeEach } from 'vitest';

// A choice kept in localStorage (the working season, the rating system) must not leak from one
// test into the next.
beforeEach(() => localStorage.clear());

// jsdom has no media queries: a dark device, no reduced motion
globalThis.matchMedia ??= () =>
  Object.assign(new EventTarget(), { matches: false }) as MediaQueryList;

// In the app the snack bar comes after the first page (S12.3); a test finds it there
await preloadNotifier();
