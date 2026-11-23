import { EnumGameStatus } from '@sfl/schemas';

/**
 * The status of a saved game follows its statistics (GLOSSARY: new is a game without
 * statistics, a draft has them). A skipped week stays skipped; published comes only
 * from two confirmations, so saving does not decide it.
 */
export function savedGameStatus(
  sent: EnumGameStatus | `${EnumGameStatus}` | undefined,
  statistics: number,
): EnumGameStatus {
  if (sent === EnumGameStatus.Skipped) return EnumGameStatus.Skipped;
  if (sent === EnumGameStatus.Published) return EnumGameStatus.Published;
  return statistics > 0 ? EnumGameStatus.Draft : EnumGameStatus.New;
}
