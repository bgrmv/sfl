// Who is active and who captained lately (GLOSSARY: Active player, Recent captain).
// Pure: the played games come in, two sets go out.

export interface ActivityGame {
  playedAt: Date;
  playerIds: readonly string[];
  captainIds: readonly string[];
}

export interface LeagueActivity {
  /** Played a published game in the last six months. */
  active: Set<string>;
  /** Was a captain in the last six months. */
  recentCaptains: Set<string>;
}

/** The window of "lately", in calendar months. */
export const ACTIVITY_MONTHS = 6;

/** The same day `months` earlier (UTC); a day that does not exist there becomes the last day of that month. */
export function monthsBefore(date: Date, months: number): Date {
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() - months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), last)));
}

export function leagueActivity(
  games: readonly ActivityGame[],
  today: Date,
): LeagueActivity {
  const from = monthsBefore(today, ACTIVITY_MONTHS).getTime();
  const to = today.getTime();
  const active = new Set<string>();
  const recentCaptains = new Set<string>();
  for (const g of games) {
    const at = g.playedAt.getTime();
    if (at < from || at > to) continue;
    for (const id of g.playerIds) active.add(id);
    for (const id of g.captainIds) {
      active.add(id);
      recentCaptains.add(id);
    }
  }
  return { active, recentCaptains };
}
