import { describe, expect, it } from 'vitest';

import { ZodValidationPipe } from '../../shared/pipes/custom-pipe/zod-validation.pipe';
import { SaveGameDTO, UpdateGameDTO } from './game.dto';
import { EnumGameStatus } from './game.schema';

// Shape of what the Angular client sends (IGameDTO serialized to JSON).
const team = (n: number) => ({
  id: `team${n}`,
  name: `Team ${n}`,
  color: 'RED',
  description: null,
  logo: null,
});

function playerStat(
  playerId: string,
  teamId: string,
  overrides: Record<string, unknown> = {},
) {
  return {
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
  };
}

const clientGame = {
  number: 3,
  season: 2025,
  playedAt: new Date('2025-05-10T17:00:00.000Z').toISOString(),
  status: EnumGameStatus.Published,
  halfTimeAfter: 0,
  teams: [team(1), team(2)],
  kornatovskyLink: '',
  kornatovskyNote: '',
  description: '',
  statistics: [
    playerStat('p1', 'team1', { isCaptain: true, position: 'GK' }),
    playerStat('p2', 'team2', { isCaptain: true, position: 'FWD' }),
  ],
};

describe('game DTOs accept client payloads', () => {
  it('POST/PUT body (SaveGameDTO) incl. extra id and no metadata', () => {
    const pipe = new ZodValidationPipe(SaveGameDTO);
    expect(() => pipe.transform({ ...clientGame, id: 'x' })).not.toThrow();
  });

  it('PATCH body (UpdateGameDTO)', () => {
    const pipe = new ZodValidationPipe(UpdateGameDTO);
    expect(() => pipe.transform({ ...clientGame, id: 'x' })).not.toThrow();
  });
});

describe('game rules checked by the DTO', () => {
  const pipe = new ZodValidationPipe(SaveGameDTO);
  const messagesOf = (body: unknown): string[] => {
    try {
      pipe.transform(body);
      return [];
    } catch (error: any) {
      return error.getResponse().issues.map((i: any) => i.message);
    }
  };
  const stats = (...rows: ReturnType<typeof playerStat>[]) => ({
    ...clientGame,
    statistics: rows,
  });
  const captain1 = playerStat('p1', 'team1', {
    isCaptain: true,
    position: 'GK',
  });
  const captain2 = playerStat('p2', 'team2', {
    isCaptain: true,
    position: 'GK',
  });

  it('a team without a captain is rejected', () => {
    expect(
      messagesOf(
        stats(captain1, playerStat('p2', 'team2', { position: 'GK' })),
      ),
    ).toContain('Each team needs exactly one captain');
  });

  it('two captains in one team are rejected', () => {
    expect(
      messagesOf(
        stats(
          captain1,
          captain2,
          playerStat('p3', 'team1', { isCaptain: true, position: 'DEF' }),
        ),
      ),
    ).toContain('Each team needs exactly one captain');
  });

  it('a transfer player (rows in both teams) does not break the captain rule', () => {
    const half = { position: 'DEF', positionDetail: null };

    expect(
      messagesOf({
        ...stats(
          captain1,
          captain2,
          playerStat('p3', 'team1', {
            position: 'DEF',
            isDual: true,
            halves: [half, null],
          }),
          playerStat('p3', 'team2', {
            position: 'DEF',
            isDual: true,
            halves: [null, half],
          }),
        ),
        halfTimeAfter: 0,
      }),
    ).toEqual([]);
  });

  it('a transfer before S26/27 is published only with its halves entered (S10.118)', () => {
    const dual = { position: 'DEF', isDual: true };

    expect(
      messagesOf({
        ...stats(
          captain1,
          captain2,
          playerStat('p3', 'team1', dual),
          playerStat('p3', 'team2', dual),
        ),
        halfTimeAfter: null,
      }),
    ).toEqual(
      expect.arrayContaining(['Mark the half-time in the order of the goals']),
    );
  });

  it('a captain cannot be a transfer player (S10.117)', () => {
    const dual = { position: 'GK', isDual: true, isCaptain: true };

    expect(
      messagesOf({
        ...stats(
          playerStat('p1', 'team1', dual),
          playerStat('p1', 'team2', dual),
        ),
        status: EnumGameStatus.Draft,
      }),
    ).toContain('A captain cannot be a transfer player');
  });

  it('a statistic of a team that is not in the game is rejected', () => {
    expect(
      messagesOf(stats(captain1, captain2, playerStat('p3', 'team9'))),
    ).toContain('A statistic refers to a team that is not in the game');
  });

  it('a published game before S26/27 needs no positions: there were none (S10.127)', () => {
    expect(
      messagesOf(stats(captain1, captain2, playerStat('p3', 'team1'))),
    ).toEqual([]);
  });

  it('a draft or a new game may have players without a position', () => {
    for (const status of [EnumGameStatus.Draft, EnumGameStatus.New]) {
      expect(
        messagesOf({
          ...stats(captain1, captain2, playerStat('p3', 'team1')),
          status,
        }),
      ).toEqual([]);
    }
  });
});
