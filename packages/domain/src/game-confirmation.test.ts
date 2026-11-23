import { describe, expect, it } from 'vitest';

import { confirmationRefusal } from './game-confirmation.js';

const game = (confirmed: string[], editors: string[]) => ({
  confirmations: confirmed.map(accountId => ({ accountId })),
  editors,
});

describe('confirmationRefusal (GLOSSARY: confirmation)', () => {
  it('the one who filled the game may confirm it first', () => {
    expect(confirmationRefusal(game([], ['ann']), 'ann')).toBeNull();
  });

  it('nobody confirms twice', () => {
    expect(confirmationRefusal(game(['ann'], []), 'ann')).toBe('twice');
  });

  it('two people who both filled the game do not publish it alone', () => {
    expect(confirmationRefusal(game(['ann'], ['ann', 'bob']), 'bob')).toBe(
      'fillers',
    );
  });

  it('one who did not fill it publishes with the one who did, in any order', () => {
    expect(confirmationRefusal(game(['ann'], ['ann']), 'cat')).toBeNull();
    expect(confirmationRefusal(game(['cat'], ['ann']), 'ann')).toBeNull();
  });

  it('a game without the record of who filled it asks only for two people', () => {
    expect(confirmationRefusal(game(['ann'], []), 'bob')).toBeNull();
    expect(
      confirmationRefusal({ confirmations: [{ accountId: 'ann' }] }, 'bob'),
    ).toBeNull();
  });
});
