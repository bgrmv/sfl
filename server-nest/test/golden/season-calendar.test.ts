// Check of the season calendar rule (S10.82) against the real league history.
//
// The rule: a season starts on the first Saturday after 1 December and is named by the year it
// ends; game 1 is that Saturday (`@sfl/domain`, `season-calendar.ts`). This test reads
// the games of the anonymized snapshot (the same dump as the golden master, see S2.2) and counts
// how many of them agree with the rule. It asserts nothing: it prints a summary and writes
// `season-calendar-report.json` (counts only, no names) next to the dump, so the owner can
// decide between a migration and a list of exceptions. Without the dump the test is skipped.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { matchesSeasonCalendar, seasonOf, gameWeek } from '@sfl/domain';
import mongoose from 'mongoose';
import { describe, it } from 'vitest';

const { EJSON } = mongoose.mongo.BSON;

const DIR = resolve(
  process.env.SFL_GOLDEN_DIR ||
    join(__dirname, '..', '..', '..', '_dumps', 'prod-2026-11-12-anonymized'),
);
const GAMES = join(DIR, 'prod.games.json');

describe.skipIf(!existsSync(GAMES))('season calendar vs the history', () => {
  it('reports how many games follow the rule', () => {
    const games = (
      EJSON.parse(readFileSync(GAMES, 'utf8'), { relaxed: false }) as any[]
    ).filter(g => g.playedAt instanceof Date);

    const reasons: Record<string, number> = {};
    const numberShift: Record<string, number> = {};
    const seasonShift: Record<string, number> = {};
    const weekdays: Record<string, number> = {};
    const examples: Record<string, unknown[]> = {};
    let ok = 0;

    for (const g of games) {
      const playedAt: Date = g.playedAt;
      weekdays[playedAt.getUTCDay()] =
        (weekdays[playedAt.getUTCDay()] ?? 0) + 1;
      const verdict = matchesSeasonCalendar({
        playedAt,
        season: g.season,
        number: g.number,
      });
      if (verdict.ok) {
        ok++;
        continue;
      }
      reasons[verdict.reason] = (reasons[verdict.reason] ?? 0) + 1;
      const shiftN = String(g.number - gameWeek(playedAt));
      const shiftS = String(g.season - seasonOf(playedAt));
      numberShift[shiftN] = (numberShift[shiftN] ?? 0) + 1;
      seasonShift[shiftS] = (seasonShift[shiftS] ?? 0) + 1;
      const list = (examples[verdict.reason] ??= []);
      if (list.length < 5) {
        list.push({
          playedAt: playedAt.toISOString().slice(0, 10),
          season: g.season,
          number: g.number,
          ruleSeason: seasonOf(playedAt),
          ruleNumber: gameWeek(playedAt),
        });
      }
    }

    const report = {
      games: games.length,
      follow: ok,
      differ: games.length - ok,
      reasons,
      weekdays,
      numberMinusRule: numberShift,
      seasonMinusRule: seasonShift,
      examples,
    };
    writeFileSync(
      join(DIR, 'season-calendar-report.json'),
      JSON.stringify(report, null, 2),
    );
    console.log('Season calendar report:', JSON.stringify(report, null, 2));
  });
});
