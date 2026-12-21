// League rules for a Game: score, result, captains, MVP and what a player gets
// out of it. The vocabulary is GLOSSARY.md; a test is named after the rule.
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  GameMetadataError,
} from './game-metadata.js';
import { EnumPlayerPosition, EnumPlayerPositionDetail } from './metadata.js';

const WHITE = 'team-white'; // first draft
const RED = 'team-red'; // second draft

const calcGame = (game: any) => calculateGameMetadata(game);
const calcPlayer = (playerId: string, game: any) =>
  calculatePlayerGameResultMetadata(playerId, game);

const stat = (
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
  positionDetail: null,
  ...overrides,
});

/** Captains: `white-cap` and `red-cap`, plus whatever the case adds. */
const game = (...extra: ReturnType<typeof stat>[]) => ({
  id: 'game-1',
  teams: [{ id: WHITE }, { id: RED }],
  statistics: [
    stat('white-cap', WHITE, { isCaptain: true }),
    stat('red-cap', RED, { isCaptain: true }),
    ...extra,
  ],
});

/** Overrides of the captains' own statistics. */
const withCaptains = (white: object, red: object, ...extra: any[]) => {
  const g = game(...extra);
  g.statistics[0] = { ...g.statistics[0], ...white };
  g.statistics[1] = { ...g.statistics[1], ...red };
  return g;
};

/** The player's result in a game: first game metadata, then the player's. */
const resultOf = (playerId: string, g: ReturnType<typeof game>) =>
  calcPlayer(playerId, { ...g, metadata: calcGame(g) });

describe('Game: score', () => {
  it('a foot goal and a penalty count 1 each', () => {
    const m = calcGame(
      withCaptains({ goalsByFoot: 2, goalsByPenalty: 1 }, { goalsByFoot: 1 }),
    );

    expect(m.score).toEqual([3, 1]);
  });

  it('a head goal counts 2', () => {
    const m = calcGame(withCaptains({ goalsByHead: 2 }, {}));

    expect(m.score).toEqual([4, 0]);
    expect(m.totalGoals).toBe(4);
  });

  it('the goals of all players of a team add up', () => {
    const m = calcGame(
      game(
        stat('white-2', WHITE, { goalsByFoot: 1 }),
        stat('red-2', RED, { goalsByFoot: 2 }),
      ),
    );

    expect(m.score).toEqual([1, 2]);
    expect(m.scoreFirstDraft).toBe(1);
    expect(m.scoreSecondDraft).toBe(2);
  });

  it('a game without goals is a 0:0 draw', () => {
    const m = calcGame(game());

    expect(m).toMatchObject({
      score: [0, 0],
      scoreIsDraw: true,
      teamWon: null,
      teamLost: null,
      totalGoals: 0,
      totalPoints: 0,
    });
  });

  it('an assist is a point but not a goal', () => {
    const m = calcGame(withCaptains({ assists: 3 }, {}));

    expect(m).toMatchObject({ totalAssists: 3, totalGoals: 0, totalPoints: 3 });
  });

  it('a statistic of a team that is not in the game is an error', () => {
    expect(() =>
      calcGame(game(stat('ghost', 'team-blue', { goalsByFoot: 1 }))),
    ).toThrow(GameMetadataError);
  });

  it('an own goal counts for the opponent team', () => {
    const m = calcGame(withCaptains({ goalsByOwn: 1 }, {}));

    expect(m.score).toEqual([0, 1]);
  });
});

describe('Game: result of the teams', () => {
  it('the team with the bigger score wins, the other loses', () => {
    const m = calcGame(withCaptains({ goalsByFoot: 2 }, { goalsByFoot: 1 }));

    expect(m).toMatchObject({
      teamWon: WHITE,
      teamLost: RED,
      isTeamFromFirstDraftWon: true,
      isTeamFromFirstDraftLost: false,
      isTeamFromSecondDraftWon: false,
      isTeamFromSecondDraftLost: true,
    });
  });

  it('the second draft can win too', () => {
    const m = calcGame(withCaptains({}, { goalsByFoot: 1 }));

    expect(m).toMatchObject({
      teamWon: RED,
      teamLost: WHITE,
      isTeamFromSecondDraftWon: true,
    });
  });

  it('a draw has neither a winner nor a loser', () => {
    const m = calcGame(withCaptains({ goalsByFoot: 1 }, { goalsByFoot: 1 }));

    expect(m).toMatchObject({
      scoreIsDraw: true,
      teamWon: null,
      teamLost: null,
      isTeamFromFirstDraftWon: false,
      isTeamFromSecondDraftWon: false,
    });
  });
});

describe('Game: captains', () => {
  it('each draft has its captain; the winning captain is the winner', () => {
    const m = calcGame(withCaptains({ goalsByFoot: 1 }, {}));

    expect(m).toMatchObject({
      captainFirstDraft: 'white-cap',
      captainSecondDraft: 'red-cap',
      captainWon: 'white-cap',
      captainLost: 'red-cap',
      isCaptainFirstDraftWon: true,
      isCaptainSecondDraftLost: true,
    });
  });

  it('in a draw both captains have a draw', () => {
    const m = calcGame(game());

    expect(m).toMatchObject({
      isCaptainFirstDraftDraw: true,
      isCaptainSecondDraftDraw: true,
      isCaptainFirstDraftWon: false,
      isCaptainSecondDraftLost: false,
    });
  });

  it('in a draw there is no winning and no losing captain', () => {
    const m = calcGame(game());

    expect(m.captainWon).toBeNull();
    expect(m.captainLost).toBeNull();
  });

  it('a game without a captain in a draft is rejected', () => {
    const g = game();
    g.statistics[1].isCaptain = false;

    expect(() => calcGame(g)).toThrow(
      expect.objectContaining({ code: 'CAPTAINS_COUNT' }),
    );
  });
});

describe('Game: MVP', () => {
  it('the player named by the organizer is MVP', () => {
    const m = calcGame(game(stat('star', WHITE, { isMVP: true })));

    expect(m.mvpListIds).toEqual(['star']);
  });

  it('the assist leader is MVP by assists; leaders in a tie all are', () => {
    const m = calcGame(
      withCaptains(
        { assists: 2 },
        { assists: 2 },
        stat('x', WHITE, { assists: 1 }),
      ),
    );

    expect(m.mvpByAssistsIds.sort()).toEqual(['red-cap', 'white-cap']);
  });

  it('without assists there is no MVP by assists', () => {
    const m = calcGame(game());

    expect(m.mvpByAssistsIds).toEqual([]);
  });

  it('without goals there is no MVP by goals', () => {
    const m = calcGame(game());

    expect(m.mvpByGoalsIds).toEqual([]);
  });

  it('the goal leader is MVP by goals, whatever the kind of goals', () => {
    const m = calcGame(withCaptains({ goalsByFoot: 3 }, { goalsByFoot: 1 }));

    expect(m.mvpByGoalsIds).toEqual(['white-cap']);
  });

  it('a head goal is worth two foot goals for the MVP by goals', () => {
    const m = calcGame(withCaptains({ goalsByFoot: 2 }, { goalsByHead: 1 }));

    expect(m.mvpByGoalsIds.sort()).toEqual(['red-cap', 'white-cap']);
  });
});

describe('Player in a Game: result', () => {
  it('a player of the winning first draft wins, of the losing second draft loses', () => {
    const g = withCaptains({ goalsByFoot: 1 }, {}, stat('white-2', WHITE));

    expect(resultOf('white-2', g)).toMatchObject({
      hasWon: true,
      hasLose: false,
      hasDraw: false,
      asFirstDraft: true,
      asSecondDraft: false,
    });
  });

  it('everybody has a draw when the score is a draw', () => {
    const r = resultOf('white-cap', game());

    expect(r).toMatchObject({ hasDraw: true, hasWon: false, hasLose: false });
  });

  it('a player of the winning second draft wins', () => {
    const g = withCaptains({}, { goalsByFoot: 3 }, stat('red-2', RED));

    expect(resultOf('red-2', g)).toMatchObject({
      hasWon: true,
      hasLose: false,
      asSecondDraft: true,
    });
  });

  it('a player of the losing second draft loses', () => {
    const g = withCaptains({ goalsByFoot: 3 }, {}, stat('red-2', RED));

    expect(resultOf('red-2', g)).toMatchObject({
      hasLose: true,
      hasWon: false,
    });
  });

  it('a captain is marked as captain, a player with a position keeps it', () => {
    const g = game(
      stat('keeper', WHITE, { position: EnumPlayerPosition.Goalkeeper }),
    );

    expect(resultOf('white-cap', g)).toMatchObject({
      asCaptain: true,
      hasPosition: null,
    });
    expect(resultOf('keeper', g)).toMatchObject({
      asCaptain: false,
      hasPosition: EnumPlayerPosition.Goalkeeper,
    });
  });

  it('the direction reaches the player and does not change the role', () => {
    const g = game(
      stat('back', WHITE, {
        position: EnumPlayerPosition.Defender,
        positionDetail: EnumPlayerPositionDetail.Sea,
      }),
      stat('plain', RED, { position: EnumPlayerPosition.Midfielder }),
    );

    expect(resultOf('back', g)).toMatchObject({
      hasPosition: 'DEF',
      hasPositionDetail: 'SEA',
    });
    expect(resultOf('plain', g)).toMatchObject({
      hasPosition: 'MID',
      hasPositionDetail: null,
    });
  });

  it('the MVP flags of the game reach the player', () => {
    const g = withCaptains(
      { assists: 1 },
      {},
      stat('star', RED, { isMVP: true }),
    );

    expect(resultOf('star', g)).toMatchObject({
      isMvp: true,
      isMvpByAssists: false,
    });
    expect(resultOf('white-cap', g)).toMatchObject({
      isMvp: false,
      isMvpByAssists: true,
    });
  });
});

describe('Player in a Game: goals and points', () => {
  it('assists and foot goals add up to the points', () => {
    const g = withCaptains({ goalsByFoot: 2, assists: 3 }, {});

    expect(resultOf('white-cap', g)).toMatchObject({
      totalGoalsByFoot: 2,
      totalAssists: 3,
      totalGoals: 2,
      totalPoints: 5,
    });
  });

  it('a penalty is counted as a penalty goal', () => {
    const g = withCaptains({ goalsByPenalty: 2 }, {});

    expect(resultOf('white-cap', g)).toMatchObject({
      totalGoalsByPenalty: 2,
      totalGoals: 2,
    });
  });

  it('a head goal weighs 2, a foot goal and a penalty 1, for the player', () => {
    const g = withCaptains(
      { goalsByFoot: 1, goalsByHead: 1, goalsByPenalty: 1, assists: 1 },
      {},
    );

    expect(resultOf('white-cap', g)).toMatchObject({
      totalGoals: 4,
      totalPoints: 5,
    });
  });

  it('an own goal costs the author a point', () => {
    const g = withCaptains({ goalsByOwn: 1, assists: 1 }, {});

    expect(resultOf('white-cap', g)).toMatchObject({
      totalGoalsByOwn: 1,
      totalPoints: 0,
    });
  });
});

describe('Player in a Game: dual (plays for both teams)', () => {
  const dualGame = () =>
    withCaptains(
      { goalsByFoot: 2 },
      {},
      stat('guest', WHITE, { goalsByFoot: 1, assists: 1 }),
      stat('guest', RED, { goalsByFoot: 1 }),
    );

  it('neither wins, loses nor draws, and plays for both drafts', () => {
    expect(resultOf('guest', dualGame())).toMatchObject({
      hasWon: false,
      hasLose: false,
      hasDraw: false,
      asFirstDraft: true,
      asSecondDraft: true,
    });
  });

  it('goals and assists of both teams count for the dual player', () => {
    expect(resultOf('guest', dualGame())).toMatchObject({
      totalGoalsByFoot: 2,
      totalAssists: 1,
      totalPoints: 3,
    });
  });

  it('the goals of a dual player go to the team they were scored for', () => {
    const m = calcGame(dualGame());

    expect(m.score).toEqual([3, 1]);
  });
});

describe('Game: statistics of one player on both sides', () => {
  it('the players of each draft are listed by draft', () => {
    const m = calcGame(game(stat('white-2', WHITE), stat('red-2', RED)));

    expect(m.playerIdsOfFirstDraft).toEqual(['white-cap', 'white-2']);
    expect(m.playerIdsOfSecondDraft).toEqual(['red-cap', 'red-2']);
    expect(m.totalPlayers).toBe(4);
  });

  it('a dual player is one player, listed in both drafts', () => {
    const m = calcGame(game(stat('guest', WHITE), stat('guest', RED)));

    expect(m.totalPlayers).toBe(3);
    expect(m.playerIdsOfFirstDraft).toContain('guest');
    expect(m.playerIdsOfSecondDraft).toContain('guest');
  });
});

describe('Game: the positional system from S26/27 only (S10.127)', () => {
  it('a game before S26/27 has no positional numbers: null, not counted', () => {
    const g = { ...game(), season: 2026 };
    const player = resultOf('white-cap', g);
    expect(player.positional).toBeNull();
    expect(player.ancient).toBeDefined();
  });

  it('a game from S26/27 has both systems', () => {
    const g = { ...game(), season: 2027 };
    expect(resultOf('white-cap', g).positional).toBeDefined();
    expect(resultOf('white-cap', g).positional).not.toBeNull();
  });
});
