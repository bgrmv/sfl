import { describe, expect, it } from 'vitest';
import { EnumGameStatus } from '@sfl/schemas';

import { savedGameStatus } from './game-status.js';

describe('savedGameStatus (GLOSSARY: game status)', () => {
  it('a game with statistics is a draft, whatever the saving person sent', () => {
    expect(savedGameStatus(EnumGameStatus.New, 1)).toBe(EnumGameStatus.Draft);
    expect(savedGameStatus(undefined, 12)).toBe(EnumGameStatus.Draft);
    expect(savedGameStatus(EnumGameStatus.Draft, 12)).toBe(
      EnumGameStatus.Draft,
    );
  });

  it('a game without statistics is new, a draft emptied goes back to new', () => {
    expect(savedGameStatus(undefined, 0)).toBe(EnumGameStatus.New);
    expect(savedGameStatus(EnumGameStatus.Draft, 0)).toBe(EnumGameStatus.New);
  });

  it('a skipped week stays skipped, a published game is not decided by saving', () => {
    expect(savedGameStatus(EnumGameStatus.Skipped, 0)).toBe(
      EnumGameStatus.Skipped,
    );
    expect(savedGameStatus(EnumGameStatus.Published, 12)).toBe(
      EnumGameStatus.Published,
    );
  });
});

describe('savedGameStatus and the review (S10.142)', () => {
  it('a game on review stays on review while it has statistics', () => {
    expect(
      savedGameStatus(EnumGameStatus.Draft, 12, EnumGameStatus.Review),
    ).toBe(EnumGameStatus.Review);
    expect(savedGameStatus(undefined, 12, EnumGameStatus.Review)).toBe(
      EnumGameStatus.Review,
    );
    expect(savedGameStatus(undefined, 0, EnumGameStatus.Review)).toBe(
      EnumGameStatus.New,
    );
  });

  it('saving does not send a draft to review', () => {
    expect(savedGameStatus(EnumGameStatus.Review, 12)).toBe(
      EnumGameStatus.Draft,
    );
    expect(
      savedGameStatus(EnumGameStatus.Review, 12, EnumGameStatus.Draft),
    ).toBe(EnumGameStatus.Draft);
  });
});
