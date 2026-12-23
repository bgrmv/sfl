import { EnumGameStatus } from '@sfl/schemas';

/**
 * The status of a saved game follows its statistics (GLOSSARY: new is a game without
 * statistics, a draft has them). A skipped week stays skipped; review and published come
 * only from the confirmations, so saving does not decide them: a game on review stays on
 * review while it has statistics (S10.142), whatever the saving person sent.
 */
export function savedGameStatus(
  sent: EnumGameStatus | `${EnumGameStatus}` | undefined,
  statistics: number,
  stored?: EnumGameStatus | `${EnumGameStatus}`,
): EnumGameStatus {
  if (sent === EnumGameStatus.Skipped) return EnumGameStatus.Skipped;
  if (sent === EnumGameStatus.Published) return EnumGameStatus.Published;
  if (statistics === 0) return EnumGameStatus.New;
  return stored === EnumGameStatus.Review
    ? EnumGameStatus.Review
    : EnumGameStatus.Draft;
}
