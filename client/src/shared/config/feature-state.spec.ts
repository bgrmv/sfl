import { TestBed } from '@angular/core/testing';
import type { Features } from '@sfl/schemas';
import { NEVER, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_FLAGS, FEATURES } from './feature-flags';
import { FeatureState } from './feature-state';

const build = {
  ...FEATURES,
  FF_PUBLIC_PAGE_TAGS: { ...FEATURES.FF_PUBLIC_PAGE_TAGS, enabled: false },
};

describe('FeatureState: the flags of the build and the choice of the owner (S8.29)', () => {
  let state: FeatureState;
  const on = (key: keyof typeof FEATURES) => state.flags()[key].enabled;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: FEATURE_FLAGS, useValue: build }],
    });
    state = TestBed.inject(FeatureState);
  });
  afterEach(() => vi.useRealTimers());

  const answer = (features: Features, who = 'me') => {
    const request = new Subject<Features>();
    state.follow(request, who);
    request.next(features);
    request.complete();
  };

  it('before an answer every flag is as in the build', () => {
    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(false);
    expect(on('FF_PUBLIC_PAGE_GAMES')).toBe(true);
  });

  it('the server turns a flag on and off, the others stay; an unknown name is ignored', () => {
    answer({
      on: ['FF_PUBLIC_PAGE_TAGS', 'FF_GONE'],
      off: ['FF_PUBLIC_PAGE_GAMES'],
    });

    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(true);
    expect(on('FF_PUBLIC_PAGE_GAMES')).toBe(false);
    expect(on('FF_PUBLIC_PAGE_STATS')).toBe(true);
    expect(Object.keys(state.flags())).toEqual(Object.keys(FEATURES));
  });

  it('the same answer again changes nothing, so no block is drawn anew', () => {
    answer({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] });
    const before = state.flags();
    answer({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] });

    expect(state.flags()).toBe(before);
  });

  it('a page waits for the answer about the person who asks', async () => {
    const request = new Subject<Features>();
    state.follow(request, 'me');
    const ready = vi.fn();
    void state.ready().then(ready);
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();

    request.next({ on: [], off: [] });
    await state.ready();
    expect(ready).toHaveBeenCalled();
  });

  it('a silent server does not hold the site: it opens as built', async () => {
    state.follow(NEVER, 'me');
    vi.advanceTimersByTime(3000);

    await state.ready();
    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(false);
  });

  it('a late answer about the person before does not count', () => {
    const old = new Subject<Features>();
    state.follow(old, 'admin');
    answer({ on: [], off: [] }, 'guest');
    old.next({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] });

    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(false);
  });

  it('a failure keeps the flags of the same person and forgets those of another', () => {
    answer({ on: ['FF_PUBLIC_PAGE_TAGS'], off: [] }, 'admin');

    state.follow(
      throwError(() => new Error('down')),
      'admin',
    );
    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(true);

    state.follow(
      throwError(() => new Error('down')),
      'guest',
    );
    expect(on('FF_PUBLIC_PAGE_TAGS')).toBe(false);
  });
});
