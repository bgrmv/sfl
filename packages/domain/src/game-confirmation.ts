/** Why a person may not confirm a draft (GLOSSARY: confirmation, S10.35). */
export type ConfirmationRefusal = 'twice' | 'fillers';

export interface GameToConfirm {
  confirmations?: readonly { accountId?: string }[];
  /** Who saved the game; a game saved before the record has none. */
  editors?: readonly string[];
}

/**
 * Two different people publish a draft, and at least one of them did not fill it:
 * the one who filled the game may confirm, but not together with another who filled
 * it too. Null when the person may confirm.
 */
export function confirmationRefusal(
  game: GameToConfirm,
  accountId: string,
): ConfirmationRefusal | null {
  const confirmed = (game.confirmations ?? []).map(c => c.accountId);
  if (confirmed.includes(accountId)) return 'twice';
  const editors = new Set(game.editors ?? []);
  const after = [...confirmed, accountId];
  const publishes = new Set(after).size >= 2;
  if (publishes && after.every(id => id !== undefined && editors.has(id))) {
    return 'fillers';
  }
  return null;
}
