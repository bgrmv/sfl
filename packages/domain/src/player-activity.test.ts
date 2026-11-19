import { describe, expect, it } from 'vitest';
import { leagueActivity, monthsBefore, type ActivityGame } from './player-activity.js';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const game = (
  iso: string,
  playerIds: string[],
  captainIds: string[] = [],
): ActivityGame => ({ playedAt: day(iso), playerIds, captainIds });

const TODAY = day('2026-11-19');

describe('active players and recent captains (S10.84)', () => {
  it('goes six calendar months back and clamps the end of a short month', () => {
    expect(monthsBefore(TODAY, 6)).toEqual(day('2026-05-19'));
    expect(monthsBefore(day('2026-08-31'), 6)).toEqual(day('2026-02-28'));
    expect(monthsBefore(day('2026-02-01'), 6)).toEqual(day('2025-08-01'));
  });

  it('counts the border day as active, the day before as rare', () => {
    const a = leagueActivity(
      [game('2026-05-19', ['edge']), game('2026-05-18', ['late'])],
      TODAY,
    );
    expect(a.active.has('edge')).toBe(true);
    expect(a.active.has('late')).toBe(false);
  });

  it('knows a captain as active and as recent captain', () => {
    const a = leagueActivity([game('2026-11-12', ['p', 'c'], ['c'])], TODAY);
    expect([...a.recentCaptains]).toEqual(['c']);
    expect(a.active.has('c')).toBe(true);
  });

  it('forgets a captain of long ago but keeps him active if he played since', () => {
    const a = leagueActivity(
      [game('2025-12-06', ['c'], ['c']), game('2026-10-31', ['c'])],
      TODAY,
    );
    expect(a.recentCaptains.has('c')).toBe(false);
    expect(a.active.has('c')).toBe(true);
  });

  it('ignores games after the day and an empty history', () => {
    expect(leagueActivity([game('2026-11-26', ['x'])], TODAY).active.size).toBe(0);
    const empty = leagueActivity([], TODAY);
    expect(empty.active.size).toBe(0);
    expect(empty.recentCaptains.size).toBe(0);
  });

  it('a newcomer with no game is rare until the first game', () => {
    expect(leagueActivity([game('2026-11-12', ['old'])], TODAY).active.has('new')).toBe(false);
  });
});
