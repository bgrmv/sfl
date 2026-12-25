import { TestBed } from '@angular/core/testing';
import { seasonOf } from '@sfl/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SeasonStore, WORKING_SEASON_KEY } from './season.store';

const today = seasonOf(new Date());
const fresh = () => {
  TestBed.resetTestingModule();
  return TestBed.inject(SeasonStore);
};

describe('SeasonStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('starts at the season of today and offers the seasons from it down', () => {
    const store = fresh();

    expect(store.season()).toBe(today);
    expect(store.choices()[0]).toBe(today);
    expect(store.choices().at(-1)).toBe(2011);
  });

  it('one choice for the whole admin: select changes the season, a bad value does not', () => {
    const store = fresh();

    store.select(2024);
    expect(store.season()).toBe(2024);
    expect(store.label()).toBe('S23/24');

    store.select(NaN);
    store.select(1999);
    expect(store.season()).toBe(2024);
  });

  it('the working season is kept in this browser: the next visit opens it (S10.103)', () => {
    fresh().select(2024);

    expect(JSON.parse(localStorage.getItem(WORKING_SEASON_KEY)!)).toEqual({
      season: 2024,
      chosenIn: today,
    });
    expect(fresh().season()).toBe(2024);
  });

  it('a new season starts with itself: a choice made in the last season is dropped', () => {
    localStorage.setItem(
      WORKING_SEASON_KEY,
      JSON.stringify({ season: 2024, chosenIn: today - 1 }),
    );

    expect(fresh().season()).toBe(today);
    expect(localStorage.getItem(WORKING_SEASON_KEY)).toBeNull();
  });

  it('a broken record is ignored', () => {
    for (const raw of ['{', '"x"', '{"season":1999,"chosenIn":0}']) {
      localStorage.setItem(WORKING_SEASON_KEY, raw);
      expect(fresh().season()).toBe(today);
    }
    localStorage.setItem(
      WORKING_SEASON_KEY,
      JSON.stringify({ season: today + 3, chosenIn: today }),
    );
    expect(fresh().season()).toBe(today);
  });

  it('a closing starts the next season early: it is offered and opened for everybody (S10.140)', () => {
    const store = fresh();
    store.select(2024);

    store.start(today + 1);
    expect(store.season()).toBe(today + 1);
    expect(store.latest()).toBe(today + 1);
    expect(store.choices()[0]).toBe(today + 1);
  });

  it('a season started already does not take the choice of the person away', () => {
    const store = fresh();
    store.start(today + 1);
    store.select(2024);
    store.start(today + 1);
    expect(store.season()).toBe(2024);
    // Nor after a reload, before the server has answered
    const again = fresh();
    expect(again.season()).toBe(2024);
    again.start(today + 1);
    expect(again.season()).toBe(2024);

    again.start(today);
    expect(again.latest()).toBe(today + 1);
  });
});
