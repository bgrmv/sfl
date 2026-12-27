import { positionCode } from '@sfl/schemas';
import { LEAGUE_TEXTS } from '../i18n/league';

/** The full name of a position in the language of the page: `DEF` and `SEA` is "Sea defender". */
export function positionText(
  role: string | null | undefined,
  detail?: string | null,
): string {
  const names = LEAGUE_TEXTS().positions;
  if (!role) return names.none;
  const code = positionCode(role, detail);
  // An unknown role (old data) is shown as it is, never a crash
  return names[code as keyof typeof names] ?? role;
}
