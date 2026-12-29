import { saturdaysOfSeason } from '@sfl/domain';
import { TestApp } from './test-app';

export const moderator = (t: TestApp) => `Bearer ${t.moderatorToken}`;

export const editor = (t: TestApp) => `Bearer ${t.editorToken}`;

export const bearer = (t: TestApp) => `Bearer ${t.token}`;

export const isSuccess = (status: number) => status >= 200 && status < 300;

let counter = 0;

/**
 * Creates players through the API, returns them with populated users. All of them hide the surname
 * (S10.168), so "Secret" in an answer for a visitor is a leak.
 */
export async function createPlayers(t: TestApp, count: number) {
  const body = Array.from({ length: count }, () => {
    counter += 1;
    return {
      nickname: `player-${counter}`,
      // The counter lives on through the files of a worker (no isolation, S2.9)
      number: ((counter - 1) % 999) + 1,
      user: {
        email: `player-${counter}@sfl.test`,
        name: 'Test',
        surname: 'Secret',
      },
    };
  });

  const res = await t
    .api()
    .post('/rest/players')
    .set('Authorization', bearer(t))
    .send({ players: body });
  await t
    .model('User')
    .updateMany(
      { nickname: { $in: body.map(p => p.nickname) } },
      { surnameHidden: true },
    );

  // The nickname is of the person (S10.95): the answer has it under `user`
  return (res.body.data as { id: string; user: { nickname: string } }[]).map(
    p => ({ ...p, nickname: p.user.nickname }),
  );
}

const team = (id: string, name: string, color: 'WHITE' | 'RED') => ({
  id,
  name,
  color,
  description: '',
  logo: '',
});

export const TEAM_WHITE = team(
  '64b7f0f0f0f0f0f0f0f0aa01',
  'White team',
  'WHITE',
);
export const TEAM_RED = team('64b7f0f0f0f0f0f0f0f0aa02', 'Red team', 'RED');

export const stat = (
  playerId: string,
  teamId: string,
  overrides: Record<string, unknown> = {},
) => ({
  playerId,
  teamId,
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByOwn: 0,
  goalsByPenalty: 0,
  assists: 0,
  isMVP: false,
  isDual: false,
  isCaptain: false,
  position: null,
  ...overrides,
});

/**
 * The afternoon of a game: the Saturday its season and number stand for (S10.82). A number or a
 * season that is wrong on purpose gets the first Saturday: the schema refuses it, not the date.
 */
export const gameDay = (season: number, number: number) => {
  const saturdays = saturdaysOfSeason(Number(season));
  const day = saturdays[number - 1] ?? saturdays[0];
  return new Date(day.getTime() + 10 * 3_600_000).toISOString();
};

/**
 * A valid game body: white captain scores 2 with the leg, red captain 1. The date follows
 * from the season and the number unless it is given.
 */
export function gameBody(
  playerIds: [string, string],
  overrides: Record<string, unknown> = {},
) {
  const { number = 1, season = 2024 } = overrides as {
    number?: number;
    season?: number;
  };
  const body = {
    number,
    season,
    playedAt: overrides.playedAt ?? gameDay(season, number),
    status: 'published',
    teams: [TEAM_WHITE, TEAM_RED],
    kornatovskyLink: '',
    kornatovskyNote: '',
    description: '',
    statistics: [
      stat(playerIds[0], TEAM_WHITE.id, {
        isCaptain: true,
        goalsByFoot: 2,
        position: 'GK',
      }),
      stat(playerIds[1], TEAM_RED.id, {
        isCaptain: true,
        goalsByFoot: 1,
        position: 'FWD',
      }),
    ],
    ...overrides,
  };
  // From S26/27 the tests name the order themselves, with the halves
  return season < 2027 && !('events' in overrides)
    ? { ...withOrder(body), ...overrides }
    : body;
}

const COUNTERS = [
  ['goalsByFoot', 'goal'],
  ['goalsByHead', 'head'],
  ['goalsByPenalty', 'penalty'],
  ['goalsByOwn', 'own'],
] as const;

/**
 * The half-time and an order of the goals that agrees with the totals: a published game of any
 * season needs them (S10.225). An assist goes to a goal by foot when there is one: before a header
 * it would weigh 2.
 */
export function withOrder<T extends object>(body: T) {
  const { statistics, teams } = body as unknown as {
    statistics: Record<string, unknown>[];
    teams: { id: string }[];
  };
  const events = statistics.flatMap(s =>
    COUNTERS.flatMap(([key, kind]) =>
      Array.from({ length: Number(s[key] ?? 0) }, () => ({
        n: 0,
        kind,
        teamId: String(
          kind === 'own' ? teams.find(x => x.id !== s.teamId)?.id : s.teamId,
        ),
        authorId: String(s.playerId),
        assistIds: [] as string[],
      })),
    ),
  );
  events.forEach((e, i) => (e.n = i + 1));
  const byFootFirst = [...events].sort(
    (a, b) => Number(a.kind !== 'goal') - Number(b.kind !== 'goal'),
  );
  for (const s of statistics) {
    const id = String(s.playerId);
    byFootFirst
      .filter(
        e =>
          (e.kind === 'goal' || e.kind === 'head') &&
          e.teamId === s.teamId &&
          e.authorId !== id &&
          e.assistIds.length < 3,
      )
      .slice(0, Number(s.assists ?? 0))
      .forEach(e => e.assistIds.push(id));
  }
  return { ...body, halfTimeAfter: Math.ceil(events.length / 2), events };
}

/**
 * From S26/27 each team has one goalkeeper in each half (P-10, S10.130): the red captain of
 * `gameBody` plays forward, so he keeps the goal here.
 * And a game has an MVP (S10.157): the white captain.
 */
export function withGoalkeepers<
  T extends { statistics: Record<string, unknown>[] },
>(body: T): T {
  return {
    ...body,
    statistics: body.statistics.map((s, i) =>
      i === 1 ? { ...s, position: 'GK' } : { ...s, isMVP: true },
    ),
  };
}

/** The order of the goals of `gameBody`: from S26/27 a published game needs it (P-09, S10.114). */
export function gameOrder(playerIds: [string, string]) {
  const goal = (n: number, teamId: string, authorId: string) => ({
    n,
    kind: 'goal',
    teamId,
    authorId,
    assistIds: [],
  });
  return [
    goal(1, TEAM_WHITE.id, playerIds[0]),
    goal(2, TEAM_WHITE.id, playerIds[0]),
    goal(3, TEAM_RED.id, playerIds[1]),
  ];
}

/**
 * A game as a league does it (S10.35): the body is saved as a draft and published
 * by two confirmations of two people. A body with another status is saved as it is.
 * Answers like `POST /games`: the status and the body of the saved game.
 */
export async function postGame(t: TestApp, body: Record<string, unknown>) {
  const wantsPublished = body.status === 'published';
  const created = await t
    .api()
    .post('/rest/games')
    .set('Authorization', bearer(t))
    .send(wantsPublished ? { ...body, status: 'draft' } : body);
  if (!wantsPublished || !isSuccess(created.status)) return created;

  const published = await confirmTwice(t, created.body.data.id);
  created.body.data = published.body.data;
  return created;
}

/** The admin and the moderator confirm the game: the second one publishes it. */
export async function confirmTwice(t: TestApp, id: string) {
  // The admin creates the games of the tests: his vote sends one to review (S10.142)
  const first = await t
    .api()
    .post(`/rest/games/${id}/confirm`)
    .set('Authorization', bearer(t));
  if (first.status !== 201) return first;
  return await t
    .api()
    .post(`/rest/games/${id}/confirm`)
    .set('Authorization', moderator(t));
}

/** The published game goes back to a draft: its numbers leave the ratings. */
export async function revokeGame(t: TestApp, id: string, reason = 'A mistake') {
  return await t
    .api()
    .post(`/rest/games/${id}/revoke`)
    .set('Authorization', bearer(t))
    .send({ reason });
}

/** The admin takes the lease of a game: only the holder saves it (S10.54). */
export async function lockGame(t: TestApp, id: string, token = bearer(t)) {
  return await t
    .api()
    .post(`/rest/games/${id}/lock`)
    .set('Authorization', token);
}
