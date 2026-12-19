import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_LOADING_MS, steadyLoading } from './steady-loading';

describe('steadyLoading: a skeleton that does not blink', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(initial: boolean) {
    const source = signal(initial);
    const shown = TestBed.runInInjectionContext(() => steadyLoading(source));
    const flush = () => TestBed.tick();
    flush();
    return { source, shown, flush };
  }

  it('turns on at once and stays a second even if the answer is quick', () => {
    const { source, shown, flush } = setup(false);
    expect(shown()).toBe(false);

    source.set(true);
    flush();
    expect(shown()).toBe(true);

    vi.advanceTimersByTime(50);
    source.set(false);
    flush();
    expect(shown()).toBe(true);

    vi.advanceTimersByTime(MIN_LOADING_MS - 60);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(20);
    expect(shown()).toBe(false);
  });

  it('a slow answer turns it off when it comes', () => {
    const { source, shown, flush } = setup(true);

    vi.advanceTimersByTime(MIN_LOADING_MS + 500);
    source.set(false);
    flush();
    expect(shown()).toBe(false);
  });

  it('a new load during the pause keeps it on', () => {
    const { source, shown, flush } = setup(true);
    source.set(false);
    flush();
    source.set(true);
    flush();

    vi.advanceTimersByTime(MIN_LOADING_MS * 2);
    expect(shown()).toBe(true);
  });
});
