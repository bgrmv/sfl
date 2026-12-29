// Every example H-xx and every check P-xx of docs/specs/halves.md through the API (S10.112):
// the game of the example is saved and published, the metadata of the game and the season
// of the player have the numbers of the spec in both systems; a broken check stops the
// publication. The games come from the fixture of the domain, the same as its tests.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { playerPointsBreakdown } from '../../../packages/domain/src/game-metadata';
import { EXAMPLES, gameOf } from '../../../packages/domain/src/halves.fixtures';
import {
  bearer,
  confirmTwice,
  createPlayers,
  gameDay,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

type Body = Record<string, any>;
/** A transfer whose halves are not entered: halves were always played, it waits for them. */
const halvesMissing = (example: (typeof EXAMPLES)[string]) => {
  const game = gameOf(example);
  return (
    game.halfTimeAfter === null &&
    game.statistics.filter(s => s.playerId === 'p').length > 1
  );
};
const numbers = (system: Record<string, number>) => [
  system.totalPoints,
  system.plusMinus,
  system.lastResult,
];

describe('API: the examples and the checks of the halves', () => {
  let t: TestApp;
  /** The ids of the fixture (`p`, `r`, `b`, `red`, `blue`) become the ones of the database */
  let ids: Record<string, string>;
  let number = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const [p, r, b] = (await createPlayers(t, 3)).map(x => x.id);
    ids = { p, r, b, red: TEAM_WHITE.id, blue: TEAM_RED.id };
  });
  afterAll(() => t.close());

  const id = (value: unknown) => ids[String(value)] ?? String(value);

  /** The body of `POST /games` for the game of an example. */
  const bodyOf = (key: string): Body => {
    const game = gameOf(EXAMPLES[key]);
    const season = game.season ?? 2027;
    return {
      number: ++number,
      season,
      playedAt: gameDay(season, number),
      status: 'draft',
      teams: [TEAM_WHITE, TEAM_RED],
      kornatovskyLink: '',
      kornatovskyNote: '',
      description: '',
      // An old game is published only with the half-time too (S10.225)
      halfTimeAfter:
        game.halfTimeAfter ?? (halvesMissing(EXAMPLES[key]) ? null : 0),
      events: game.events?.map((e, i) => ({
        n: i + 1,
        kind: e.kind,
        teamId: id(e.teamId),
        authorId: id(e.authorId),
        assistIds: e.assistIds.map(id),
      })),
      statistics: game.statistics.map((s, i) => ({
        playerId: id(s.playerId),
        teamId: id(s.teamId),
        goalsByFoot: s.goalsByFoot ?? 0,
        goalsByHead: s.goalsByHead ?? 0,
        goalsByPenalty: s.goalsByPenalty ?? 0,
        goalsByOwn: s.goalsByOwn ?? 0,
        assists: s.assists ?? 0,
        // From S26/27 a game needs an MVP (S10.157)
        isMVP: season >= 2027 && i === 0,
        isDual: !!s.isDual,
        isCaptain: !!s.isCaptain,
        halves: s.halves,
        injuredInHalf: s.injuredInHalf ?? null,
      })),
    };
  };
  const save = (body: Body) =>
    t.api().post('/rest/games').set('Authorization', bearer(t)).send(body);

  describe('every example is saved and published with the numbers of the spec', () => {
    for (const [key, example] of Object.entries(EXAMPLES)) {
      it(`${key} ${example.what}`, async () => {
        const saved = await save(bodyOf(key));
        expect(saved.status, JSON.stringify(saved.body)).toBe(201);
        const player = saved.body.data.metadata.players[ids.p];
        expect(numbers(player.ancient)).toEqual(example.ancient);
        // No positional system before S26/27 (S10.127): the game stores none
        if ((example.season ?? 2027) >= 2027) {
          expect(numbers(player.positional)).toEqual(example.positional);
        } else {
          expect(player.positional).toBeNull();
        }

        const published = await confirmTwice(t, saved.body.data.id);
        if (halvesMissing(example)) {
          // Halves were always played: a transfer is published only once they are entered (S10.118)
          expect(published.status).toBe(400);
          expect(published.body.error.message).toContain(
            'Mark the half-time in the order of the goals',
          );
          return;
        }
        expect(published.status, JSON.stringify(published.body)).toBe(201);
      });
    }

    it('the seasons of the player are the sums of the examples, system by system', async () => {
      const res = await t
        .api()
        .get(`/rest/players/${ids.p}`)
        .set('Authorization', bearer(t));
      const bySeason = res.body.data.metadata.bySeason;
      for (const season of [2026, 2027]) {
        const examples = Object.values(EXAMPLES).filter(
          e => (e.season ?? 2027) === season && !halvesMissing(e),
        );
        const sum = (pick: (e: (typeof examples)[number]) => number[]) =>
          examples.map(pick).reduce((a, b) => a.map((v, i) => v + b[i]));
        expect(numbers(bySeason[season].ancientRatingSystem)).toEqual(
          sum(e => e.ancient),
        );
        // No positional system before S26/27 (S10.127): the season has no block at all (S10.133)
        const positional = season >= 2027;
        if (positional)
          expect(numbers(bySeason[season].positionalRatingSystem)).toEqual(
            sum(e => e.positional),
          );
        else
          expect(bySeason[season]).not.toHaveProperty('positionalRatingSystem');
        // The outcomes of each system (S10.116): their counts follow the outcome of every game
        const systems = positional
          ? (['ancient', 'positional'] as const)
          : (['ancient'] as const);
        for (const system of systems) {
          const outcomes = examples.map(
            e => playerPointsBreakdown(gameOf(e), 'p')[system].outcome,
          );
          const count = (o: string) => outcomes.filter(x => x === o).length;
          expect(
            bySeason[season][`${system}RatingSystem`],
            `${season} ${system}`,
          ).toMatchObject({
            totalWonGames: count('W'),
            totalDraws: count('D'),
            totalLostGames: count('L'),
            totalInjuries: count('I'),
          });
        }
      }
    });
  });

  describe('every check stops the publication of a game S26/27', () => {
    const p = (body: Body) =>
      body.statistics.filter((s: Body) => s.playerId === ids.p);
    const half = (position: string) => ({ position, positionDetail: null });
    const BROKEN: Record<string, (body: Body) => void> = {
      'P-01': body => {
        body.halfTimeAfter = null;
      },
      'P-03': body => {
        p(body)[0].halves = [
          half('DEF'),
          { position: null, positionDetail: null },
        ];
      },
      'P-04': body => {
        p(body)[0].halves = [null, null];
      },
      'P-05': body => {
        p(body)[0].halves = [null, half('DEF')];
      },
      'P-06': body => {
        p(body)[0].halves = [half('DEF'), null];
      },
      'P-07': body => {
        p(body)[0].injuredInHalf = 1;
      },
      'P-08': body => {
        body.statistics.push({
          ...p(body)[0],
          teamId: ids.blue,
          goalsByFoot: 0,
          assists: 0,
          isCaptain: false,
          isDual: true,
        });
        p(body)[0].isDual = true;
      },
      // The order of the goals is required from S26/27 (S10.114): a draft is saved without it
      'P-09': body => {
        delete body.events;
      },
    };

    for (const [rule, breakIt] of Object.entries(BROKEN)) {
      it(`${rule} is refused at the confirmation`, async () => {
        const body = bodyOf('H-02');
        breakIt(body);
        const saved = await save(body);
        expect(saved.status, JSON.stringify(saved.body)).toBe(201);
        const res = await confirmTwice(t, saved.body.data.id);
        expect(res.status).toBe(400);
        if (rule === 'P-09') {
          expect(JSON.stringify(res.body)).toContain(
            'Enter the order of all the goals',
          );
        }
      });
    }

    it('P-09 a game S26/27 published straight away without its order is refused on save', async () => {
      const body = bodyOf('H-02');
      delete body.events;
      body.status = 'published';
      const saved = await save(body);
      expect(saved.status).toBe(400);
      expect(JSON.stringify(saved.body)).toContain(
        'Enter the order of all the goals',
      );
    });

    it('P-02 a divider after more goals than the game has is refused on save', async () => {
      const body = bodyOf('H-02');
      body.halfTimeAfter = body.events.length + 1;
      body.status = 'published';
      const saved = await save(body);
      expect(saved.status).toBe(400);
    });

    it('a game before S26/27 waits for the half-time and the order too (S10.225)', async () => {
      const body = bodyOf('H-13');
      body.halfTimeAfter = null;
      delete body.events;
      const saved = await save(body);
      expect(saved.status).toBe(201);
      const res = await confirmTwice(t, saved.body.data.id);
      expect(res.status).toBe(400);
      expect(res.body.error.message).toBe(
        'Mark the half-time in the order of the goals; Enter the order of all the goals',
      );
    });
  });
});
