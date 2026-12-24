#!/usr/bin/env node
// The scale of the forecast (S10.147, docs/specs/forecast.md): the spread (root mean square) of
// the difference of the points of the two teams in the played games, for each scoring system.
// Every game with statistics counts, whatever the status of its record (only `skipped` is out):
// the scale is how games turn out, and on 2026-12-24 production had no published game yet
// (the season 2026 waited on review, S10.142).
// Reads the LOCAL database only (a copy of production after `pnpm db:pull-prod`); the result goes
// into FORECAST_SCALE of packages/domain/src/forecast.ts by hand.
//
//   pnpm forecast:calibrate            mongodb://mongodb:27017, database sfl
//   SFL_MONGO_URL=... pnpm forecast:calibrate
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.SFL_MONGO_URL || 'mongodb://mongodb:27017';
const host = new URL(url.replace(/^mongodb(\+srv)?:/, 'http:')).hostname;
if (!['mongodb', 'localhost', '127.0.0.1'].includes(host)) {
  console.error(`forecast: only a local database is read, not ${host}`);
  process.exit(1);
}

const require = createRequire(join(ROOT, 'server-nest', 'package.json'));
const { MongoClient } = require('mongoose').mongo;
const domain = await import(
  pathToFileURL(join(ROOT, 'packages', 'domain', 'dist', 'index.js')).href
);

const client = new MongoClient(url, { serverSelectionTimeoutMS: 5000 });
await client.connect();
try {
  const games = await client
    .db('sfl')
    .collection('games')
    .find({ status: { $ne: 'skipped' } })
    .toArray();
  const diffs = { ancient: [], positional: [] };
  const byStatus = {};
  for (const g of games) {
    if ((g.teams ?? []).length !== 2 || !g.statistics?.length) continue;
    byStatus[g.status] = (byStatus[g.status] ?? 0) + 1;
    const input = {
      season: g.season,
      halfTimeAfter: g.halfTimeAfter,
      events: g.events,
      teams: g.teams.map(t => ({ id: String(t._id ?? t.id) })),
      statistics: g.statistics.map(r => ({
        ...r,
        playerId: String(r.playerId),
        teamId: String(r.teamId),
      })),
    };
    for (const system of ['ancient', 'positional']) {
      // The positional system exists from S26/27 only (S10.127)
      if (system === 'positional' && g.season < 2027) continue;
      const [a, b] = domain.teamGamePoints(input, system);
      diffs[system].push(a - b);
    }
  }
  const rms = xs =>
    Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / (xs.length || 1));
  console.log(
    `games with statistics: ${Object.entries(byStatus)
      .map(([status, n]) => `${status} ${n}`)
      .join(', ')}`,
  );
  for (const system of ['ancient', 'positional'])
    console.log(
      `${system}: ${diffs[system].length} games, scale ${rms(diffs[system]).toFixed(1)} (now ${domain.FORECAST_SCALE[system]})`,
    );
} finally {
  await client.close();
}
