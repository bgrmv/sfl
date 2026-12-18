import { TestBed } from '@angular/core/testing';
import { seasonOf } from '@sfl/domain';
import { describe, expect, it } from 'vitest';
import { SeasonStore } from './season.store';

describe('SeasonStore', () => {
  it('starts at the season of today and offers the seasons from it down', () => {
    const store = TestBed.inject(SeasonStore);
    const today = seasonOf(new Date());

    expect(store.season()).toBe(today);
    expect(store.choices()[0]).toBe(today);
    expect(store.choices().at(-1)).toBe(2011);
  });

  it('one choice for the whole admin: select changes the season, a bad value does not', () => {
    const store = TestBed.inject(SeasonStore);
    const today = store.season();

    store.select(2024);
    expect(store.season()).toBe(2024);
    expect(store.label()).toBe('S23/24');

    store.select(NaN);
    store.select(1999);
    expect(store.season()).toBe(2024);
    store.select(today);
  });
});
