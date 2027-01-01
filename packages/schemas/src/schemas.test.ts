import { describe, expect, it } from 'vitest';

import { openApiRef, openApiSchemas } from './openapi.js';
import { EnumGameStatus, EnumPlayerPosition, EnumTeamColor } from './enums.js';
import {
  fanTallySchema,
  topFansQuerySchema,
  PERMISSION_AREAS,
  PERMISSION_KEYS,
  PERMISSIONS,
  GAME_RULE_MESSAGES,
  gameInputSchema,
  statsRangeQuerySchema,
  gameRevokeSchema,
  gameRuleViolations,
  gameSchema,
  gameTodoInputSchema,
  gameTodoPatchSchema,
  gameUpdateInputSchema,
  fanInputSchema,
  FAN_NAME_MAX,
  commentInputSchema,
  commentModerationSchema,
  commentSchema,
  mediaInputSchema,
  mediaSchema,
  playerEditFormSchema,
  playerSchema,
  playerStatisticSchema,
  devSignInSchema,
  teamInputSchema,
  accessRequestInputSchema,
  TEAM_DESCRIPTION_MAX,
  TEAM_LOGO_MAX,
  TEAM_NAME_MAX,
} from './schemas.js';

const stat = (overrides: Record<string, unknown> = {}) => ({
  playerId: 'p1',
  teamId: 'team1',
  goalsByFoot: 0,
  goalsByHead: 0,
  goalsByOwn: 0,
  goalsByPenalty: 0,
  assists: 0,
  isMVP: false,
  isDual: false,
  isCaptain: false,
  position: EnumPlayerPosition.Goalkeeper,
  ...overrides,
});

const team = (n: number) => ({
  id: `team${n}`,
  name: `Team ${n}`,
  color: EnumTeamColor.Red,
  description: null,
  logo: null,
});

const game = (overrides: Record<string, unknown> = {}) => ({
  number: 3,
  season: 2025,
  playedAt: '2025-05-10T17:00:00.000Z',
  status: EnumGameStatus.Published,
  halfTimeAfter: 0,
  teams: [team(1), team(2)],
  kornatovskyLink: '',
  kornatovskyNote: '',
  description: '',
  statistics: [
    stat({ playerId: 'p1', teamId: 'team1', isCaptain: true }),
    stat({ playerId: 'p2', teamId: 'team2', isCaptain: true }),
  ],
  ...overrides,
});

const messagesOf = (
  schema: { safeParse: (v: unknown) => any },
  value: unknown,
) => {
  const result = schema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map((issue: { message: string }) => issue.message);
};

describe('playerStatisticSchema', () => {
  it('accepts a statistic', () => {
    expect(playerStatisticSchema.safeParse(stat()).success).toBe(true);
  });

  it('a game saved before own goals has no goalsByOwn: it is 0', () => {
    const { goalsByOwn, ...old } = stat();
    expect(goalsByOwn).toBe(0);

    expect(playerStatisticSchema.parse(old).goalsByOwn).toBe(0);
  });

  it('a missing position is null (a game that is not published yet)', () => {
    const { position, ...noPosition } = stat();
    expect(position).toBeDefined();

    expect(playerStatisticSchema.parse(noPosition).position).toBeNull();
  });

  it('a missing direction is null (a game saved before directions)', () => {
    expect(playerStatisticSchema.parse(stat()).positionDetail).toBeNull();
  });

  it('keeps a direction of the role', () => {
    const row = stat({ position: 'DEF', positionDetail: 'SEA' });
    expect(playerStatisticSchema.parse(row).positionDetail).toBe('SEA');
  });

  it.each([
    [
      'a direction of another role',
      { position: 'DEF', positionDetail: 'HOLD' },
    ],
    [
      'a direction for a goalkeeper',
      { position: 'GK', positionDetail: 'CENTER' },
    ],
    [
      'a direction without a role',
      { position: null, positionDetail: 'CENTER' },
    ],
    ['an old direction', { position: 'DEF', positionDetail: 'LB' }],
  ])('rejects %s', (_name, overrides) => {
    expect(playerStatisticSchema.safeParse(stat(overrides)).success).toBe(
      false,
    );
  });

  it.each([
    ['negative goals', { goalsByFoot: -1 }],
    ['fractional assists', { assists: 1.5 }],
    ['unknown position', { position: 'XX' }],
    ['no player', { playerId: undefined }],
  ])('rejects %s', (_name, overrides) => {
    expect(playerStatisticSchema.safeParse(stat(overrides)).success).toBe(
      false,
    );
  });
});

describe('the length of the input is limited (S13.7)', () => {
  const email = (length: number) => `${'a'.repeat(length - 9)}@sfl.test`;

  it('an address is up to 254 characters', () => {
    const request = { name: 'Ivo', surname: 'Pike' };
    const parse = (length: number) =>
      accessRequestInputSchema.safeParse({ ...request, email: email(length) });
    expect(parse(254).success).toBe(true);
    expect(parse(255).success).toBe(false);
    expect(
      messagesOf(accessRequestInputSchema, { ...request, email: email(255) }),
    ).toEqual(['Up to 254 characters']);
  });

  it.each([
    ['name', TEAM_NAME_MAX],
    ['description', TEAM_DESCRIPTION_MAX],
    ['logo', TEAM_LOGO_MAX],
  ])('a team: %s is up to %i characters', (field, max) => {
    const parse = (length: number) =>
      teamInputSchema.safeParse({
        name: 'Red team',
        color: 'RED',
        [field]: 'x'.repeat(length),
      }).success;
    expect(parse(max)).toBe(true);
    expect(parse(max + 1)).toBe(false);
  });

  it('a game does not take the metadata: the server calculates them', () => {
    const body = game({ metadata: { score: [9, 0] } });
    expect('metadata' in gameInputSchema.parse(body)).toBe(false);
    expect(
      'metadata' in gameUpdateInputSchema.parse({ ...body, id: 'g1' }),
    ).toBe(false);
  });
});

describe('teamInputSchema', () => {
  const input = {
    name: 'Red team',
    color: 'RED',
    description: null,
    logo: null,
  };

  it('null description and logo become an empty string', () => {
    expect(teamInputSchema.parse(input)).toMatchObject({
      description: '',
      logo: '',
    });
  });

  it.each([
    ['a short name', { name: 'ab' }],
    ['an unknown colour', { color: 'BLUE' }],
    ['no name', { name: undefined }],
  ])('rejects %s', (_name, overrides) => {
    expect(teamInputSchema.safeParse({ ...input, ...overrides }).success).toBe(
      false,
    );
  });
});

describe('gameInputSchema', () => {
  it('accepts a game and turns playedAt into a Date', () => {
    const parsed = gameInputSchema.parse(game());

    expect(parsed.playedAt).toBeInstanceOf(Date);
    expect(parsed.playedAt.toISOString()).toBe('2025-05-10T17:00:00.000Z');
    expect(parsed.teams[0].description).toBe('');
  });

  it('a date with an offset is accepted too', () => {
    expect(
      gameInputSchema.safeParse(game({ playedAt: '2025-05-10T20:00:00+03:00' }))
        .success,
    ).toBe(true);
  });

  it.each([
    ['number 0', { number: 0 }],
    ['number 54', { number: 54 }],
    ['season 2009', { season: 2009 }],
    ['a date that is not ISO', { playedAt: 'yesterday' }],
    ['an unknown status', { status: 'furture' }],
    ['one team', { teams: [team(1)] }],
    [
      'a review link without https',
      { kornatovskyLink: 'http://sport.kornatovsky.lv/a' },
    ],
    [
      'a review link to another site',
      { kornatovskyLink: 'https://example.com/a' },
    ],
    ['a review link that is not a link', { kornatovskyLink: 'https://' }],
  ])('rejects %s', (_name, overrides) => {
    expect(gameInputSchema.safeParse(game(overrides)).success).toBe(false);
  });

  it('keeps the round review: a link to sport.kornatovsky.lv and its text (S10.98)', () => {
    const parsed = gameInputSchema.parse(
      game({
        kornatovskyLink: ' https://sport.kornatovsky.lv/2026/10/31/48-tur ',
        kornatovskyNote: '48 ТУР | BMW — HONDA 4:1\n\nТабло: ...',
      }),
    );
    expect(parsed.kornatovskyLink).toBe(
      'https://sport.kornatovsky.lv/2026/10/31/48-tur',
    );
    expect(parsed.kornatovskyNote).toContain('Табло');
  });

  it('keeps the story of the game apart from the review (S10.39, S10.98)', () => {
    const parsed = gameInputSchema.parse(
      game({ description: ' A cold day, a late winner. ' }),
    );
    expect(parsed.description).toBe('A cold day, a late winner.');
    expect(
      gameInputSchema.safeParse(game({ description: 'x'.repeat(5001) }))
        .success,
    ).toBe(false);
  });

  it('the author of the story is an account id; none by default (S10.132)', () => {
    const id = '0b0e2a52-5d7e-4d5e-9a3c-2f1d6b7c8e90';
    expect(gameInputSchema.parse(game({})).storyAuthorId).toBeNull();
    expect(
      gameInputSchema.parse(game({ storyAuthorId: id })).storyAuthorId,
    ).toBe(id);
    expect(
      gameInputSchema.parse(game({ storyAuthorId: null })).storyAuthorId,
    ).toBeNull();
    expect(
      gameInputSchema.safeParse(game({ storyAuthorId: 'Ivo' })).success,
    ).toBe(false);
    expect(
      'storyAuthor' in gameInputSchema.parse(game({ storyAuthor: 'Ivo' })),
    ).toBe(false);
  });

  it('rules: exactly one captain per team', () => {
    const noCaptain = game({
      statistics: [
        stat({ isCaptain: true }),
        stat({ playerId: 'p2', teamId: 'team2' }),
      ],
    });

    expect(messagesOf(gameInputSchema, noCaptain)).toContain(
      GAME_RULE_MESSAGES.captain,
    );
  });

  it('rules: a statistic of a team that is not in the game', () => {
    const ghost = game({
      statistics: [
        ...game().statistics,
        stat({ playerId: 'p3', teamId: 'team9' }),
      ],
    });

    expect(messagesOf(gameInputSchema, ghost)).toContain(
      GAME_RULE_MESSAGES.team,
    );
  });

  it('a skipped week is accepted without statistics', () => {
    expect(
      gameInputSchema.safeParse(game({ status: 'skipped', statistics: [] }))
        .success,
    ).toBe(true);
    expect(
      gameSchema.safeParse({ ...game(), id: 'g1', status: 'skipped' }).success,
    ).toBe(true);
  });

  it('rules: a published game before S26/27 needs no position: there were none (S10.127)', () => {
    const rows = [
      stat({ isCaptain: true }),
      stat({
        playerId: 'p2',
        teamId: 'team2',
        isCaptain: true,
        position: null,
      }),
    ];

    expect(gameInputSchema.safeParse(game({ statistics: rows })).success).toBe(
      true,
    );
  });
});

describe('gameUpdateInputSchema', () => {
  it('needs the id of the game and applies the same rules', () => {
    expect(gameUpdateInputSchema.safeParse(game()).success).toBe(false);
    expect(gameUpdateInputSchema.safeParse(game({ id: 'g1' })).success).toBe(
      true,
    );
    expect(
      messagesOf(gameUpdateInputSchema, game({ id: 'g1', statistics: [] })),
    ).toContain(GAME_RULE_MESSAGES.captain);
  });
});

describe('gameSchema (what the server sends)', () => {
  const sent = {
    id: 'g1',
    number: 3,
    season: 2025,
    playedAt: '2025-05-10T17:00:00.000Z',
    status: 'published',
    teams: [team(1), team(2)],
    statistics: [stat()],
    metadata: { anything: 'the server calculated' },
  };

  it('keeps the date as a string and the metadata as it is', () => {
    const parsed = gameSchema.parse(sent);

    expect(parsed.playedAt).toBe('2025-05-10T17:00:00.000Z');
    expect(parsed.metadata).toEqual({ anything: 'the server calculated' });
  });

  it('the snapshot of the forecast is two percents of each team in a system (S10.148)', () => {
    const forecast = { ancient: { expected: [60, 40], real: [27, 73] } };
    const withForecast = (value: unknown) =>
      gameSchema.safeParse({
        ...sent,
        metadata: { score: [1, 2], forecast: value },
      });

    expect(withForecast(forecast).data?.metadata).toEqual({
      score: [1, 2],
      forecast,
    });
    expect(
      withForecast({ ancient: { expected: [60], real: [27, 73] } }).success,
    ).toBe(false);
    expect(
      withForecast({ ancient: { expected: [101, -1], real: [27, 73] } })
        .success,
    ).toBe(false);
    expect(withForecast({}).success).toBe(false);

    // The points, the squads and the percent of the winner (S10.236)
    const pair = [3.5, 1];
    const whole = {
      ancient: {
        ...forecast.ancient,
        points: { expected: pair, real: pair },
        squads: { goals: pair, conceded: pair, plusMinus: pair, balance: pair },
      },
      winnerExpected: 40,
    };
    expect(withForecast(whole).data?.metadata.forecast).toEqual(whole);
    expect(withForecast({ ...whole, winnerExpected: 0 }).success).toBe(false);
  });

  it('a game without a review gets an empty link and text (S10.98)', () => {
    expect(gameSchema.parse(sent)).toMatchObject({
      kornatovskyLink: '',
      kornatovskyNote: '',
      description: '',
    });
  });

  it('rejects an unknown status and a missing id', () => {
    expect(gameSchema.safeParse({ ...sent, status: 'furture' }).success).toBe(
      false,
    );
    expect(gameSchema.safeParse({ ...sent, id: undefined }).success).toBe(
      false,
    );
  });
});

describe('playerSchema (what the server sends)', () => {
  const shown = { displayName: 'Gerd M.' };

  it('a public player has no email, surname and user id', () => {
    const parsed = playerSchema.parse({
      id: 'p1',
      ...shown,
      user: { name: 'Gerd' },
    });

    expect(parsed.user).toEqual({ name: 'Gerd' });
    // The captain comes from the games, not from the card (S10.135)
    expect(parsed).not.toHaveProperty('isCaptain');
  });

  it('an admin gets the whole user', () => {
    const user = { id: 'u1', email: 'a@sfl.test', name: 'A', surname: 'B' };

    expect(playerSchema.parse({ id: 'p1', ...shown, user }).user).toEqual(user);
  });

  it('rejects a player without a name to show (S10.95)', () => {
    expect(playerSchema.safeParse({ id: 'p1', user: {} }).success).toBe(false);
  });
});

describe('devSignInSchema (S8.19)', () => {
  it('takes an optional user id, rejects anything else as the id', () => {
    expect(devSignInSchema.safeParse({}).success).toBe(true);
    expect(
      devSignInSchema.safeParse({
        userId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(true);
    expect(devSignInSchema.safeParse({ userId: 'admin' }).success).toBe(false);
  });
});

describe('gameRuleViolations (the rules the client form uses too)', () => {
  const rows = (overrides: Record<string, unknown> = {}) => game(overrides);
  const check = (g: ReturnType<typeof game>) =>
    gameRuleViolations(
      g as unknown as Parameters<typeof gameRuleViolations>[0],
    );

  it('a good game has no violations', () => {
    expect(check(rows())).toEqual([]);
  });

  it('names the team that has no captain and the team that has two', () => {
    const g = rows({
      statistics: [
        stat({ playerId: 'p1', teamId: 'team1', isCaptain: true }),
        stat({ playerId: 'p3', teamId: 'team1', isCaptain: true }),
        stat({ playerId: 'p2', teamId: 'team2' }),
      ],
    });

    expect(check(g)).toEqual([
      { rule: 'captain', teamId: 'team1' },
      { rule: 'captain', teamId: 'team2' },
    ]);
  });

  it('a published game before S26/27 has no positions to check (S10.127)', () => {
    const g = rows({
      statistics: [
        stat({ playerId: 'p1', isCaptain: true, position: null }),
        stat({ playerId: 'p2', teamId: 'team2', isCaptain: true }),
        stat({ playerId: 'p3', teamId: 'team2', position: null }),
      ],
    });

    expect(check(g)).toEqual([]);
  });

  it('a draft needs no positions', () => {
    const g = rows({
      status: 'draft',
      statistics: [
        stat({ playerId: 'p1', isCaptain: true, position: null }),
        stat({
          playerId: 'p2',
          teamId: 'team2',
          isCaptain: true,
          position: null,
        }),
      ],
    });

    expect(check(g)).toEqual([]);
  });

  it('a new game without statistics is only a note: it needs no captains (S10.40)', () => {
    const empty = { statistics: [], status: EnumGameStatus.New };
    expect(messagesOf(gameInputSchema, game(empty))).toEqual([]);
    expect(
      messagesOf(
        gameInputSchema,
        game({ ...empty, status: EnumGameStatus.Draft }),
      ),
    ).toContain(GAME_RULE_MESSAGES.captain);
  });

  it('a skipped game needs no captains, no positions and no statistics', () => {
    expect(check(rows({ status: 'skipped', statistics: [] }))).toEqual([]);
  });

  it('names a player of a team that is not in the game', () => {
    const g = rows({
      statistics: [
        ...rows().statistics,
        stat({ playerId: 'p9', teamId: 'team9' }),
      ],
    });

    expect(check(g)).toContainEqual({ rule: 'team', playerId: 'p9' });
  });
});

describe('gameSchema is loose: an unknown field of the server is kept', () => {
  it('keeps extra fields of a game, a team and a statistic', () => {
    const parsed = gameSchema.parse({
      id: 'g1',
      number: 1,
      season: 2025,
      playedAt: '2025-05-10T17:00:00.000Z',
      status: 'draft',
      teams: [{ ...team(1), extraTeam: 1 }],
      statistics: [{ ...stat(), extraStat: 2 }],
      extraGame: 3,
    }) as Record<string, any>;

    expect(parsed.extraGame).toBe(3);
    expect(parsed.teams[0].extraTeam).toBe(1);
    expect(parsed.statistics[0].extraStat).toBe(2);
  });
});

describe('API response', () => {
  it('maps statuses to stable codes', async () => {
    const { apiErrorCodeFor } = await import('./api-response.js');
    expect(
      [400, 401, 403, 404, 409, 429, 500, 503, 418].map(apiErrorCodeFor),
    ).toEqual([
      'BAD_REQUEST',
      'UNAUTHORIZED',
      'FORBIDDEN',
      'NOT_FOUND',
      'CONFLICT',
      'TOO_MANY_REQUESTS',
      'INTERNAL_ERROR',
      'INTERNAL_ERROR',
      'BAD_REQUEST',
    ]);
  });

  it('accepts the error body of the API', async () => {
    const { apiErrorSchema } = await import('./api-response.js');
    const error = { status: 404, code: 'NOT_FOUND', message: 'No game' };
    expect(apiErrorSchema.safeParse(error).success).toBe(true);
    expect(apiErrorSchema.safeParse({ ...error, code: 'NOPE' }).success).toBe(
      false,
    );
  });
});

describe('Result', async () => {
  const { ok, err, fromSerialized, fromPromise } = await import('./result.js');
  type E = { code: string };
  const parse = (s: string) =>
    /^\d+$/.test(s)
      ? ok<number, E>(Number(s))
      : err<number, E>({ code: 'NaN' });

  it('maps a success and skips a failure (short-circuit)', () => {
    expect(
      parse('2')
        .map(n => n * 2)
        .unwrapOr(0),
    ).toBe(4);
    const failed = parse('x').map(n => n * 2);
    expect(failed.ok).toBe(false);
    expect(failed.unwrapOr(-1)).toBe(-1);
  });

  it('chains with andThen and stops at the first error', () => {
    const calls: string[] = [];
    const result = parse('x')
      .andThen(n => {
        calls.push('second');
        return ok<number, E>(n + 1);
      })
      .mapErr(e => `error ${e.code}`);

    expect(calls).toEqual([]);
    expect(result.match({ ok: String, err: e => e })).toBe('error NaN');
  });

  it('narrows by the discriminator ok', () => {
    const result = parse('7');
    if (result.ok) {
      expect(result.value).toBe(7);
    } else {
      throw new Error('expected a success');
    }
  });

  it('survives the JSON round trip', () => {
    const wire = JSON.parse(JSON.stringify(parse('5')));
    expect(wire).toEqual({ ok: true, data: 5 });
    expect(fromSerialized<number, E>(wire).unwrapOr(0)).toBe(5);

    const failed = JSON.parse(JSON.stringify(parse('x')));
    expect(failed).toEqual({ ok: false, error: { code: 'NaN' } });
    expect(fromSerialized<number, E>(failed).ok).toBe(false);
  });

  it('turns a rejected promise into an Err', async () => {
    const result = await fromPromise(Promise.reject(new Error('boom')), e => ({
      code: (e as Error).message,
    }));
    expect(result.match({ ok: () => 'ok', err: e => e.code })).toBe('boom');
  });
});

describe('playerEditFormSchema (the form of the player dialog, S3.16)', () => {
  const ok = {
    nickname: ' Bomber ',
    number: 9,
    user: { email: 'gerd@sfl.test', name: 'Gerd', surname: '' },
  };

  it('accepts a player without an email: no account yet (S8.19)', () => {
    const parsed = playerEditFormSchema.safeParse({
      ...ok,
      user: { ...ok.user, email: '' },
    });
    expect(parsed.success).toBe(true);
  });

  it('accepts a player without a nickname (S10.218)', () => {
    const parsed = playerEditFormSchema.safeParse({ ...ok, nickname: '  ' });
    expect(parsed.data?.nickname).toBe('');
  });

  it('accepts a player and trims the texts', () => {
    const parsed = playerEditFormSchema.safeParse(ok);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.nickname).toBe('Bomber');
  });

  it.each([
    ['number 0', { ...ok, number: 0 }, 'Number is from 1 to 999'],
    ['number 1000', { ...ok, number: 1000 }, 'Number is from 1 to 999'],
    ['a fraction', { ...ok, number: 1.5 }, 'Number is from 1 to 999'],
    [
      'a bad email',
      { ...ok, user: { ...ok.user, email: 'nope' } },
      'Enter a valid email',
    ],
  ])('rejects %s with a readable message', (_name, body, message) => {
    const parsed = playerEditFormSchema.safeParse(body);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map(i => i.message)).toContain(message);
  });
});

describe('openApiSchemas (the document is made from the schemas, S3.19)', () => {
  const schemas = openApiSchemas() as Record<string, any>;

  it('has a component for every part of the contract', () => {
    expect(Object.keys(schemas).sort()).toEqual([
      'AccessRequest',
      'AccessRequestApproveInput',
      'AccessRequestInput',
      'AccountStateInput',
      'AdminUser',
      'ApiError',
      'BackupStatus',
      'Birthday',
      'BirthdayInput',
      'Comment',
      'CommentInQueue',
      'CommentInput',
      'CommentModeration',
      'DevSignInInput',
      'ErrorResponse',
      'FanInput',
      'FanOption',
      'FeatureAudience',
      'FeatureAudienceInput',
      'Features',
      'Game',
      'GameAdditions',
      'GameDuelAnswer',
      'GameHistory',
      'GameInput',
      'GameRevoke',
      'GameTodoInput',
      'GameTodoPatch',
      'GameTodoReplyInput',
      'GameUpdateInput',
      'Invitation',
      'InvitationInput',
      'InvitationList',
      'InvitationPreview',
      'LinkPlayerInput',
      'Media',
      'MediaAlbums',
      'MediaBulk',
      'MediaCovers',
      'MediaFolders',
      'MediaInput',
      'MediaOrder',
      'MediaPatch',
      'MediaSummary',
      'MissingGames',
      'MyPermissions',
      'NicknameInput',
      'NotificationCounts',
      'NotificationPage',
      'NotificationReadAll',
      'Permission',
      'PermissionInput',
      'Player',
      'PlayerClaim',
      'PlayerClaimDecision',
      'PlayerClaimInput',
      'PlayerClaimReject',
      'PlayerProfile',
      'PlayerSeasonGames',
      'PlayersCompare',
      'Preferences',
      'PreferencesInput',
      'ProcessQueue',
      'Profile',
      'ProfileInput',
      'QueueWeeks',
      'RegistrationInput',
      'RegistrationStatus',
      'SeasonCloseReason',
      'SeasonClosing',
      'SeasonClosingOverview',
      'SeasonDrafts',
      'ServerHistory',
      'ServerStatus',
      'SessionUser',
      'ShownBirthday',
      'SkippedWeek',
      'StatsRange',
      'StoryAuthorOption',
      'SurnameInput',
      'Tag',
      'TagInput',
      'TagListInput',
      'TagMerge',
      'TagPage',
      'TagPatch',
      'Team',
      'TeamInput',
      'TopFan',
      'TournamentEntrants',
      'UserBlockInput',
      'UserInviteInput',
      'UserRolesInput',
      'UserUpdateInput',
      'VisitInput',
      'VisitsReport',
      'YoutubeInput',
    ]);
  });

  it('describes the rules of the schema: required fields, limits, the enum of the status', () => {
    expect(schemas.GameInput.required).toEqual(
      expect.arrayContaining(['number', 'season', 'status', 'teams']),
    );
    expect(schemas.GameInput.properties.number).toMatchObject({
      type: 'integer',
      minimum: 1,
      // The day of a friendly game (S10.227); a game of the league is stopped at 53 by a rule
      maximum: 99991231,
    });
    expect(schemas.Game.properties.status.enum).toEqual([
      'new',
      'draft',
      'review',
      'published',
      'skipped',
    ]);
  });

  it('the error body is the one of the API: ok false, status, code, message', () => {
    expect(schemas.ErrorResponse.properties.error.required).toEqual(
      expect.arrayContaining(['status', 'code', 'message']),
    );
    expect(schemas.ApiError.properties.code.enum).toContain(
      'VALIDATION_FAILED',
    );
  });

  it('is plain JSON and a ref points into the components', () => {
    expect(JSON.parse(JSON.stringify(schemas))).toEqual(schemas);
    expect(openApiRef('Game')).toEqual({ $ref: '#/components/schemas/Game' });
  });
});

describe('mediaInputSchema and mediaSchema (S10.19)', () => {
  const id = '64b7f0f0f0f0f0f0f0f0aa01';

  it('accepts a caption and the ids of a game and a player, or none', () => {
    expect(mediaInputSchema.safeParse({}).success).toBe(true);
    expect(
      mediaInputSchema.safeParse({
        caption: ' Final ',
        gameId: id,
        playerIds: [id],
      }).data,
    ).toEqual({ caption: 'Final', gameId: id, playerIds: [id] });
  });

  it.each([
    ['a caption over 200 characters', { caption: 'x'.repeat(201) }],
    ['a game id that is not an id', { gameId: 'nope' }],
    ['a player id that is not an id', { playerIds: ['123'] }],
  ])('rejects %s', (_name, body) => {
    expect(mediaInputSchema.safeParse(body).success).toBe(false);
  });

  it('a photo of the server has its kind, its links and its copies', () => {
    const photo = {
      id,
      kind: 'photo',
      source: 'upload',
      status: 'published',
      caption: '',
      season: 2026,
      takenAt: null,
      gameId: null,
      playerIds: [],
      tagIds: [],
      variants: [{ size: 320, width: 320, height: 213 }],
      videoId: null,
      createdAt: null,
    };
    expect(mediaSchema.safeParse(photo).success).toBe(true);
    expect(mediaSchema.safeParse({ ...photo, kind: 'gif' }).success).toBe(
      false,
    );
  });

  it('an item of the to-do list may point to every step of the wizard, Review is the eighth', () => {
    const at = (step: number) =>
      gameTodoInputSchema.safeParse({ text: 'Who scored?', step }).success;
    expect([0, 6, 7, 8].map(at)).toEqual([true, true, true, false]);
  });
});

describe('comments (S10.22)', () => {
  const gameId = '64b7f0f0f0f0f0f0f0f0aa01';

  it('accepts a text and trims it; the name comes from the profile, not the body (S10.92)', () => {
    expect(
      commentInputSchema.safeParse({ gameId, name: 'Sly', text: ' Rematch? ' })
        .data,
    ).toEqual({ gameId, text: 'Rematch?' });
  });

  it.each([
    ['an empty text', { gameId, text: ' ' }],
    ['a text over 1000 characters', { gameId, text: 'x'.repeat(1001) }],
    ['a game that is not an id', { gameId: 'nope', text: 'Hi there' }],
  ])('rejects %s', (_name, body) => {
    expect(commentInputSchema.safeParse(body).success).toBe(false);
  });

  it('the visitor cannot choose the status: only a verdict of the admin is approved or rejected', () => {
    expect(
      commentModerationSchema.safeParse({ status: 'approved' }).success,
    ).toBe(true);
    expect(
      commentModerationSchema.safeParse({ status: 'pending' }).success,
    ).toBe(false);
    expect(
      commentModerationSchema.safeParse({
        status: 'rejected',
        reason: 'x'.repeat(201),
      }).success,
    ).toBe(false);
  });

  it('a comment of the server has the status of the list', () => {
    const ok = commentSchema.safeParse({
      id: 'c',
      gameId,
      name: 'Pike',
      text: 'x',
      status: 'approved',
    });
    expect(ok.success).toBe(true);
    expect(
      commentSchema.safeParse({
        id: 'c',
        gameId,
        name: 'Pike',
        text: 'x',
        status: 'spam',
      }).success,
    ).toBe(false);
  });
});

describe('gameRevokeSchema (S10.35)', () => {
  it('needs a reason of a few words and trims it', () => {
    expect(
      gameRevokeSchema.safeParse({ reason: ' Wrong score ' }).data,
    ).toEqual({
      reason: 'Wrong score',
    });
    expect(gameRevokeSchema.safeParse({ reason: ' ' }).success).toBe(false);
    expect(gameRevokeSchema.safeParse({ reason: 'ab' }).success).toBe(false);
    expect(
      gameRevokeSchema.safeParse({ reason: 'x'.repeat(501) }).success,
    ).toBe(false);
    expect(gameRevokeSchema.safeParse({}).success).toBe(false);
  });
});

describe('the to-do list of a game (S10.99)', () => {
  it('an item is a trimmed text with an optional step and place', () => {
    expect(
      gameTodoInputSchema.parse({ text: '  Who passed for #2?  ', step: 4 }),
    ).toEqual({
      kind: 'question',
      text: 'Who passed for #2?',
      step: 4,
      place: '',
    });
  });

  it.each([
    ['an empty text', { text: '   ' }],
    ['a text over 500 characters', { text: 'a'.repeat(501) }],
    ['a step after Review', { text: 'a', step: 8 }],
    ['a player that is not an id', { text: 'a', playerId: 'Kaspars' }],
    ['a goal before the first', { text: 'a', goal: 0 }],
    [
      'a player and a goal at once',
      { text: 'a', playerId: '64b7f0f0f0f0f0f0f0f0ffff', goal: 1 },
    ],
  ])('refuses %s', (_, body) => {
    expect(gameTodoInputSchema.safeParse(body).success).toBe(false);
  });

  it('an item may be about one player or one goal (S10.100)', () => {
    const playerId = '64b7f0f0f0f0f0f0f0f0ffff';
    expect(gameTodoInputSchema.parse({ text: 'a', playerId })).toMatchObject({
      playerId,
    });
    expect(gameTodoInputSchema.parse({ text: 'a', goal: 2 })).toMatchObject({
      goal: 2,
    });
  });

  it('a change gives the text or done', () => {
    expect(gameTodoPatchSchema.safeParse({ done: true }).success).toBe(true);
    expect(gameTodoPatchSchema.safeParse({}).success).toBe(false);
  });

  it('a save of the game does not carry the list: it is changed only by its own routes', () => {
    const parsed = gameInputSchema.parse({
      ...game(),
      todos: [{ id: 'x', text: 'forged' }],
    }) as Record<string, unknown>;
    expect(parsed.todos).toBeUndefined();
  });
});

describe('MVP medals from the season S26/27 (S10.101)', () => {
  const medalGame = (places: (number | null)[], season = 2027) =>
    game({
      season,
      // A game S26/27 is published with the half-time divider (S10.104)
      halfTimeAfter: 0,
      statistics: [
        stat({
          playerId: 'p1',
          teamId: 'team1',
          isCaptain: true,
          mvpPlace: places[0],
        }),
        stat({
          playerId: 'p2',
          teamId: 'team2',
          isCaptain: true,
          mvpPlace: places[1],
        }),
      ],
    });

  it('a medal is kept and makes the player MVP', () => {
    const parsed = gameInputSchema.parse(medalGame([1, 3]));
    expect(parsed.statistics.map(s => [s.mvpPlace, s.isMVP])).toEqual([
      [1, true],
      [3, true],
    ]);
  });

  it('a draft without a medal is saved, the publication needs an MVP (S10.157)', () => {
    const draft = { ...medalGame([null, null]), status: 'draft' };
    const parsed = gameInputSchema.parse(draft);
    expect(parsed.statistics.map(s => s.mvpPlace)).toEqual([null, null]);

    const missing = GAME_RULE_MESSAGES['mvp-missing'];
    expect(messagesOf(gameInputSchema, medalGame([null, null]))).toContain(
      missing,
    );
    expect(messagesOf(gameInputSchema, medalGame([3, null]))).not.toContain(
      missing,
    );
    // Before S26/27 an MVP is optional
    expect(
      messagesOf(gameInputSchema, medalGame([null, null], 2026)),
    ).not.toContain(missing);
  });

  it('refuses a medal before the season S26/27', () => {
    expect(messagesOf(gameInputSchema, medalGame([1, null], 2026))).toContain(
      GAME_RULE_MESSAGES['mvp-season'],
    );
  });

  it('refuses the same medal for two players', () => {
    expect(messagesOf(gameInputSchema, medalGame([2, 2]))).toContain(
      GAME_RULE_MESSAGES['mvp-place'],
    );
  });

  it('refuses a place that is not 1, 2 or 3', () => {
    expect(gameInputSchema.safeParse(medalGame([4, null])).success).toBe(false);
  });
});

describe('PERMISSIONS (S8.28, S10.105)', () => {
  it('every action belongs to an area of the page of permissions', () => {
    for (const key of PERMISSION_KEYS)
      expect(PERMISSION_AREAS).toContain(PERMISSIONS[key].area);
  });
});

describe('statsRangeQuerySchema: a period of the statistics (S10.30)', () => {
  it('takes two rounds as the season and the week, or none', () => {
    expect(
      statsRangeQuerySchema.parse({ from: '2026-30', to: '2027-4' }),
    ).toEqual({ from: '2026-30', to: '2027-4' });
    expect(statsRangeQuerySchema.parse({})).toEqual({});
  });

  it('refuses a round that is not the season and the week', () => {
    expect(statsRangeQuerySchema.safeParse({ from: '26-30' }).success).toBe(
      false,
    );
    expect(statsRangeQuerySchema.safeParse({ to: '2027' }).success).toBe(false);
  });

  it('is described in OpenAPI as the answer of the period', () => {
    expect(openApiSchemas()).toHaveProperty('StatsRange');
  });
});

describe('the fans of a game (S10.141)', () => {
  const u = (n: number) => `0b0e2a52-5d7e-4d5e-9a3c-2f1d6b7c8e9${n}`;

  it('the accounts of the fans are kept as they are given', () => {
    expect(
      gameInputSchema.parse(game({ fanIds: [u(1), u(2)] })).fanIds,
    ).toEqual([u(1), u(2)]);
  });

  it('a game without fans keeps the field out: a save does not take them away', () => {
    expect(gameInputSchema.parse(game()).fanIds).toBeUndefined();
  });

  it('a fan is named once', () => {
    expect(messagesOf(gameInputSchema, game({ fanIds: [u(1), u(1)] }))).toEqual(
      [GAME_RULE_MESSAGES['fan-twice']],
    );
  });

  it('a fan is an account: an id that is not one is refused', () => {
    expect(
      gameInputSchema.safeParse(game({ fanIds: ['64b7f0f0f0f0f0f0f0f0aa02'] }))
        .success,
    ).toBe(false);
  });

  it('the server answers each fan with the name to show and the player, if any', () => {
    const parsed = gameSchema.parse({
      ...game(),
      id: 'g1',
      fanIds: [u(1)],
      fans: [{ userId: u(1), name: 'Anna O.', playerId: null }],
    });
    expect(parsed.fans).toEqual([
      { userId: u(1), name: 'Anna O.', playerId: null },
    ]);
  });
});

describe('the games of a fan (S10.141)', () => {
  it('a player carries the count over the career and by season, or nothing', () => {
    const base = { id: 'p1', displayName: 'Ace', user: {} };
    const fanGames = { career: 3, seasons: { '2025': 1, '2026': 2 } };
    expect(playerSchema.parse({ ...base, fanGames }).fanGames).toEqual(
      fanGames,
    );
    expect(playerSchema.parse(base).fanGames).toBeUndefined();
    expect(fanTallySchema.safeParse({ career: 1.5, seasons: {} }).success).toBe(
      false,
    );
  });
});

describe('the best fans (S10.141)', () => {
  it('the career by default; a season and a limit of 1 to 100 from the query', () => {
    expect(topFansQuerySchema.parse({})).toEqual({});
    expect(topFansQuerySchema.parse({ season: '2026', limit: '3' })).toEqual({
      season: '2026',
      limit: '3',
    });
    for (const bad of [{ limit: '0' }, { limit: '101' }, { season: 'x' }]) {
      expect(topFansQuerySchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('a new fan (S10.141)', () => {
  it('a first name and a surname, trimmed', () => {
    expect(
      fanInputSchema.parse({ name: ' Anna ', surname: ' Ozola ' }),
    ).toEqual({ name: 'Anna', surname: 'Ozola' });
  });

  it.each([
    ['no first name', { name: ' ', surname: 'Ozola' }],
    ['no surname', { name: 'Anna', surname: '' }],
    ['a name too long', { name: 'A'.repeat(FAN_NAME_MAX + 1), surname: 'O' }],
  ])('refuses %s', (_name, input) => {
    expect(fanInputSchema.safeParse(input).success).toBe(false);
  });

  it('is described in OpenAPI', () => {
    expect(openApiSchemas()).toHaveProperty('FanInput');
  });
});
