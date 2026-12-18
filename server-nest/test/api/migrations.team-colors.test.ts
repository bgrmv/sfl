// BMW is yellow, HONDA red (S10.97): the old colour WHITE becomes YELLOW in teams and in the games
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  teams: number;
  games: number;
  teamsChanged: number;
  gamesChanged: number;
}

describe('API: POST /migrations/team-colors', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/team-colors')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const colorsOf = async (number: number) =>
    (await t.model('Game').collection.findOne<any>({ number })).teams.map(
      (team: { color: string }) => team.color,
    );

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 2)).map(p => p.id);
    await t.model('Team').collection.insertMany([
      { name: 'BMW', color: 'WHITE' },
      { name: 'HONDA', color: 'RED' },
    ]);
    // The fixture teams are WHITE and RED
    await t.model('Game').collection.insertMany([
      { ...gameBody(ids, { number: 1 }), metadata: {} },
      { ...gameBody(ids, { number: 2 }), metadata: {} },
    ]);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the teams and the games with WHITE and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      teams: 1,
      games: 2,
      teamsChanged: 0,
      gamesChanged: 0,
    });
    expect(await colorsOf(1)).toEqual(['WHITE', 'RED']);
  });

  it('apply makes BMW yellow in the teams and in every game; red stays', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      teamsChanged: 1,
      gamesChanged: 2,
    });
    const teams = await t.model('Team').collection.find({}).toArray();
    expect(teams.map(team => [team.name, team.color])).toEqual([
      ['BMW', 'YELLOW'],
      ['HONDA', 'RED'],
    ]);
    expect(await colorsOf(2)).toEqual(['YELLOW', 'RED']);
  });

  it('is idempotent', async () => {
    expect(await run({ apply: true })).toMatchObject({
      teams: 0,
      games: 0,
      teamsChanged: 0,
      gamesChanged: 0,
    });
  });
});
