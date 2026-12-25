import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService } from '@shared/ui/kit/feature';
import { beforeEach, describe, expect, it } from 'vitest';
import { GameNoteStore, NOTE_KEY, type ProcessedGame } from './game-note.store';

const game: ProcessedGame = {
  season: 2016,
  number: 3,
  day: '2015-12-19',
  note: 'Reds 5:4 Blues',
  review: '',
};
const user = signal<{ id: string } | null>(null);
const rights = signal(true);
const flag = signal(true);

/** A page opened anew: what is kept comes from the storage of the tab only. */
function open(on = true) {
  flag.set(on);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { user, can: () => rights() } },
      { provide: FeatureService, useValue: { isOn: () => flag() } },
    ],
  });
  const store = TestBed.inject(GameNoteStore);
  TestBed.tick();
  return store;
}

describe('GameNoteStore (S10.40)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    user.set({ id: 'me' });
    rights.set(true);
  });

  it('keeps the game, the place and the minimised window after a reload', () => {
    const store = open();
    store.start(game);
    store.moveTo({ x: 40, y: 50 });
    store.minimise();

    const again = open();
    expect(again.game()).toEqual(game);
    expect(again.open()).toBe(true);
    expect(again.minimised()).toBe(true);
    expect(again.place()).toEqual({ x: 40, y: 50 });
  });

  it('a closed note stays with the game and opens again', () => {
    const store = open();
    store.start(game);
    store.close();
    expect(open().open()).toBe(false);
    expect(store.game()).toEqual(game);
    store.show();
    expect(store.open()).toBe(true);
  });

  it('waits for the sign-in at the start of the page and does not take it for a sign-out', () => {
    open().start(game);
    user.set(null);
    const store = open();
    expect(store.game()).toBeNull();
    user.set({ id: 'me' });
    TestBed.tick();
    expect(store.game()).toEqual(game);
  });

  it('a sign-out and another person clear the text from the browser', () => {
    const store = open();
    store.start(game);
    TestBed.tick();
    user.set(null);
    TestBed.tick();
    expect(sessionStorage.getItem(NOTE_KEY)).toBeNull();

    user.set({ id: 'me' });
    TestBed.tick();
    store.start(game);
    user.set({ id: 'other' });
    expect(store.game()).toBeNull();
    TestBed.tick();
    expect(sessionStorage.getItem(NOTE_KEY)).toBeNull();
  });

  it('shows nothing without the right to edit games and with the flag off', () => {
    const store = open();
    store.start(game);
    rights.set(false);
    expect(store.game()).toBeNull();
    rights.set(true);
    expect(open(false).game()).toBeNull();
  });

  it('follows a flag that opens with the sign-in (S8.29)', () => {
    open().start(game);
    const store = open(false);
    expect(store.game()).toBeNull();
    flag.set(true);
    expect(store.game()).toEqual(game);
  });

  it('takes the new text of the same game only', () => {
    const store = open();
    store.start(game);
    store.refresh({ ...game, number: 4, note: 'another game' });
    expect(store.game()?.note).toBe('Reds 5:4 Blues');
    store.refresh({ ...game, note: 'Reds 6:4 Blues' });
    expect(store.game()?.note).toBe('Reds 6:4 Blues');
  });

  it('a broken record in the storage is no note, not an error', () => {
    sessionStorage.setItem(NOTE_KEY, '{oops');
    expect(open().game()).toBeNull();
  });
});
