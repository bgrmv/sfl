import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { calculateGameMetadata, saturdaysOfSeason } from '@sfl/domain';
import {
  EnumGameStatus,
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  EnumPlayerStatus,
  EnumTeamColor,
  type GameEvent,
  detailsOf,
  wholeGameHalves,
} from '@sfl/schemas';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Model, Types } from 'mongoose';
import { MigrationsService } from '../entities/migrations/migrations.service';
import {
  COMMENT_AUTHORS,
  COMMENT_TEXTS,
  SEED_PLAYERS,
  type SeedPlayer,
  type Tier,
} from './dev-seed.data';
import { makePng } from './png';

/**
 * The seed never reads the clock: the league "today" is this day (a Friday,
 * the day before the last game of the season is played), so two runs on any day
 * give the same database.
 */
export const SEED_ANCHOR = new Date(Date.UTC(2026, 10, 20));
export const SEED_SEASONS = [2024, 2025, 2026];

const PRNG_SEED = 20261120;
const SKIPPED_WEEK = { season: 2025, number: 17 };
const DRAFT_GAME = { season: 2026, number: 50 };
const REVOKED_GAME = { season: 2026, number: 49 };
/** Games of the oldest season have no order of the goals: the way old games are stored. */
const NO_EVENTS = (season: number, number: number) =>
  season === 2024 && number % 4 === 0;

/** Ids are counters, so the same document has the same id on every run. */
const KIND = { player: 1, team: 2, game: 3, comment: 4, media: 5 } as const;
const oid = (kind: number, i: number) =>
  new Types.ObjectId(
    kind.toString(16).padStart(8, '0') + i.toString(16).padStart(16, '0'),
  );
const uuid = (i: number) =>
  new Types.UUID(`00000000-0000-4000-8000-${i.toString(16).padStart(12, '0')}`);

// players.controller.ts gives this id to the role USER of new players
const ROLE_IDS = {
  ADMIN: new Types.ObjectId('658ddee2f71a72e6d8ea95f7'),
  USER: new Types.ObjectId('658ddee2f71a72e6d8ea95f8'),
  MODERATOR: new Types.ObjectId('658ddee2f71a72e6d8ea95f9'),
  EDITOR: new Types.ObjectId('658ddee2f71a72e6d8ea95fa'),
};
const ADMIN_UUID = uuid(1);
const MODERATOR_UUID = uuid(2);

/** Models of the collections the seed owns: they are emptied and filled again. */
const OWNED_MODELS = [
  'Audit',
  'Comment',
  'Game',
  'Invitation',
  'Media',
  'OAuthState',
  'Player',
  'Role',
  'Session',
  'Team',
  'User',
] as const;

// ---- Deterministic random ------------------------------------------------------

type Rng = () => number;

/** mulberry32: a small PRNG with a 32-bit seed. */
function createRng(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(rng: Rng, items: readonly T[]): T =>
  items[Math.floor(rng() * items.length)];

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function weighted<T>(
  rng: Rng,
  items: readonly T[],
  weight: (t: T) => number,
): T {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let r = rng() * total;
  for (const item of items) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return items[items.length - 1];
}

// ---- A game ------------------------------------------------------------------------

interface Person extends SeedPlayer {
  id: string;
}

interface Slot {
  person: Person;
  position: EnumPlayerPosition;
  positionDetail?: EnumPlayerPositionDetail | null;
}

interface SeedTeam {
  id: string;
  name: string;
  color: EnumTeamColor;
}

type Stat = {
  playerId: string;
  teamId: string;
  goalsByFoot: number;
  goalsByHead: number;
  goalsByPenalty: number;
  goalsByOwn: number;
  assists: number;
  isMVP: boolean;
  isDual: boolean;
  isCaptain: boolean;
  position: EnumPlayerPosition;
  positionDetail: EnumPlayerPositionDetail | null;
};

const { Goalkeeper, Defender, Midfielder, Forward } = EnumPlayerPosition;
const ATTACK: Record<EnumPlayerPosition, number> = {
  [Goalkeeper]: 0.05,
  [Defender]: 0.6,
  [Midfielder]: 1.5,
  [Forward]: 3,
};
const ASSIST: Record<EnumPlayerPosition, number> = {
  [Goalkeeper]: 0.1,
  [Defender]: 0.8,
  [Midfielder]: 2,
  [Forward]: 1.5,
};
const COME_RATE: Record<Tier, number> = {
  core: 0.85,
  regular: 0.5,
  rare: 0.12,
};
const STRENGTH: Record<Tier, number> = { core: 1, regular: 0.5, rare: 0.2 };

const isAvailable = (p: Person, season: number, number: number) =>
  p.from <= season &&
  season <= p.to &&
  !(
    p.injuredAfterWeek !== undefined &&
    season === p.to &&
    number > p.injuredAfterWeek
  );

// A direction of the role taken from the player id, so the seed stays the same
// on every run; the last turn of the cycle leaves it empty (a game without one).
function seedDetail(
  personId: string,
  role: EnumPlayerPosition,
): EnumPlayerPositionDetail | null {
  const details = detailsOf(role);
  if (!details.length) return null;
  const n = [...personId].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return details[n % (details.length + 1)]?.code ?? null;
}

function assignPositions(rng: Rng, members: Person[]): Slot[] {
  const slots: Slot[] = members.map(person => ({
    person,
    position:
      person.position !== Goalkeeper && rng() < 0.2
        ? pick(rng, [Defender, Midfielder, Forward])
        : person.position,
  }));
  for (const slot of slots) {
    slot.positionDetail = seedDetail(slot.person.id, slot.position);
  }
  const keepers = slots.filter(s => s.position === Goalkeeper);
  keepers.slice(1).forEach(s => {
    s.position = Defender;
    s.positionDetail = seedDetail(s.person.id, Defender);
  });
  if (!keepers.length) {
    // The last picked player who is not the captain stands in goal
    const last = slots.length > 1 ? slots[slots.length - 1] : slots[0];
    last.position = Goalkeeper;
    last.positionDetail = null;
  }
  return slots;
}

/** Players, squads, goals in order and totals of one Saturday. */
function playGame(
  rng: Rng,
  people: Person[],
  teams: [SeedTeam, SeedTeam],
  season: number,
  number: number,
) {
  const pool = people.filter(p => isAvailable(p, season, number));
  const came = pool.filter(p => rng() < COME_RATE[p.tier]);
  const size = pick(rng, [10, 12, 12, 14, 14, 14, 14, 16]);

  let captains = shuffle(
    rng,
    came.filter(p => p.captain),
  ).slice(0, 2);
  if (captains.length < 2) {
    const absent = shuffle(
      rng,
      pool.filter(p => p.captain && !captains.includes(p)),
    );
    captains = [...captains, ...absent].slice(0, 2);
  }
  let others = shuffle(
    rng,
    came.filter(p => !captains.includes(p)),
  ).slice(0, size - 2);
  if (others.length < size - 2) {
    const extra = shuffle(
      rng,
      pool.filter(p => !captains.includes(p) && !others.includes(p)),
    );
    others = [...others, ...extra].slice(0, size - 2);
  }

  // The draft: the captains pick in turn, the better ones go first
  const keyed = others.map(p => ({ p, key: STRENGTH[p.tier] + rng() }));
  others = keyed.sort((a, b) => b.key - a.key).map(k => k.p);
  const drafted: [Person[], Person[]] = [[captains[0]], [captains[1]]];
  others.forEach((p, i) => drafted[i % 2].push(p));

  const roster: [Slot[], Slot[]] = [
    assignPositions(rng, drafted[0]),
    assignPositions(rng, drafted[1]),
  ];

  // A dual player plays for both teams
  const dualChance = rng();
  const dualCandidates = roster[1].filter(
    s => s.person !== captains[1] && s.position !== Goalkeeper,
  );
  const dual =
    dualChance < 0.12 && size >= 12 && dualCandidates.length
      ? pick(rng, dualCandidates)
      : null;
  if (dual) roster[0].push({ ...dual });

  // Goals in the order they were scored
  const events: GameEvent[] = [];
  const goalsOf = (t: 0 | 1) => {
    const goals = weighted(
      rng,
      [0, 1, 2, 3, 4, 5, 6],
      g => [4, 10, 16, 18, 14, 9, 4][g],
    );
    for (let g = 0; g < goals; g++) {
      const roll = rng();
      const kind: GameEvent['kind'] =
        roll < 0.03
          ? 'own'
          : roll < 0.17
            ? 'head'
            : roll < 0.24
              ? 'penalty'
              : 'goal';
      const authors =
        kind === 'own'
          ? roster[t === 0 ? 1 : 0].filter(s => s.person !== dual?.person)
          : roster[t];
      const author = weighted(rng, authors, s =>
        kind === 'own' ? 1 : ATTACK[s.position],
      );
      const assistIds: string[] = [];
      if (kind === 'goal' || kind === 'head') {
        const r = rng();
        const count = r < 0.35 ? 0 : r < 0.85 ? 1 : 2;
        for (let a = 0; a < count; a++) {
          const candidates = roster[t].filter(
            s =>
              s.person.id !== author.person.id &&
              !assistIds.includes(s.person.id),
          );
          if (candidates.length) {
            assistIds.push(
              weighted(rng, candidates, s => ASSIST[s.position]).person.id,
            );
          }
        }
      }
      events.push({
        n: 0,
        kind,
        teamId: teams[t].id,
        authorId: author.person.id,
        assistIds,
      });
    }
  };
  goalsOf(0);
  goalsOf(1);
  // A transfer plays the 1st half for the first team and the 2nd for the other (S10.118):
  // his goals for the first team go before the half-time, for the other after it
  const shuffled = shuffle(rng, events);
  const withDual = (t: 0 | 1) => (e: GameEvent) =>
    !!dual &&
    e.teamId === teams[t].id &&
    (e.authorId === dual.person.id || e.assistIds.includes(dual.person.id));
  const before = shuffled.filter(withDual(0));
  const after = shuffled.filter(withDual(1));
  const middle = shuffled.filter(
    e => !before.includes(e) && !after.includes(e),
  );
  const ordered = [...before, ...middle, ...after].map((event, i) => ({
    ...event,
    n: i + 1,
  }));
  const halfTimeAfter = dual
    ? before.length + Math.floor(middle.length / 2)
    : null;

  // The totals of the players come from the goals in order, so they always agree
  const statistics: Stat[] = ([0, 1] as const).flatMap(t =>
    roster[t].map(({ person, position, positionDetail }) => ({
      playerId: person.id,
      teamId: teams[t].id,
      goalsByFoot: 0,
      goalsByHead: 0,
      goalsByPenalty: 0,
      goalsByOwn: 0,
      assists: 0,
      isMVP: false,
      isDual: person === dual?.person,
      isCaptain: person === captains[t],
      position,
      positionDetail: positionDetail ?? null,
      // The seasons of the seed are before S26/27: both halves in one position (ADR 0031),
      // a transfer plays one half for each team
      halves:
        person === dual?.person
          ? t === 0
            ? [{ position, positionDetail: positionDetail ?? null }, null]
            : [null, { position, positionDetail: positionDetail ?? null }]
          : [...wholeGameHalves(position, positionDetail)],
      injuredInHalf: null,
    })),
  );
  const rowOf = (playerId: string, teamId: string) =>
    statistics.find(s => s.playerId === playerId && s.teamId === teamId)!;
  const rivalOf = (teamId: string) =>
    teams[0].id === teamId ? teams[1].id : teams[0].id;
  for (const event of ordered) {
    if (event.kind === 'own') {
      rowOf(event.authorId, rivalOf(event.teamId)).goalsByOwn++;
      continue;
    }
    const scorer = rowOf(event.authorId, event.teamId);
    if (event.kind === 'head') scorer.goalsByHead++;
    else if (event.kind === 'penalty') scorer.goalsByPenalty++;
    else scorer.goalsByFoot++;
    for (const id of event.assistIds) rowOf(id, event.teamId).assists++;
  }

  // MVP: the leaders by goals, else by assists (the domain finds them), and sometimes
  // the keeper of the winners, whom the organizer adds by hand
  const calc = calculateGameMetadata({
    teams: [{ id: teams[0].id }, { id: teams[1].id }],
    statistics,
    events: ordered,
  });
  const leaders = calc.mvpByGoalsIds.length
    ? calc.mvpByGoalsIds
    : calc.mvpByAssistsIds;
  for (const id of leaders) {
    statistics.find(s => s.playerId === id)!.isMVP = true;
  }
  const keeperRoll = rng();
  if (calc.teamWon && keeperRoll < 0.3) {
    const keeper = statistics.find(
      s => s.teamId === calc.teamWon && s.position === Goalkeeper,
    );
    if (keeper) keeper.isMVP = true;
  }

  return { statistics, events: ordered, halfTimeAfter, hasDual: !!dual };
}

// ---- The league --------------------------------------------------------------------

const hours = (date: Date, h: number) =>
  new Date(date.getTime() + h * 3_600_000);

export interface SeedSummary {
  roles: number;
  users: number;
  players: number;
  teams: number;
  games: number;
  gamesByStatus: Record<string, number>;
  seasons: Record<string, number>;
  comments: number;
  media: number;
  mediaDir: string;
  note: string;
}

export interface SeedOptions {
  /** Where the sample photos are written; `MEDIA_DIR` of the server by default. */
  mediaDir?: string;
}

/**
 * Fills the database with the same league on every run (S10.x manual checks): drops
 * what the seed owns, inserts the league and lets the real code of the server
 * (`MigrationsService`, `@sfl/domain`) calculate the metadata of the games and the
 * seasons of the players. Deletes data: the caller checks the target first
 * (`assertDevDatabase`).
 */
export async function seedDev(
  app: INestApplicationContext,
  options: SeedOptions = {},
): Promise<SeedSummary> {
  const model = (name: string) =>
    app.get<Model<any>>(getModelToken(name), { strict: false });
  for (const name of OWNED_MODELS) await model(name).deleteMany({});

  const stamp = new Date(Date.UTC(2023, 10, 1));
  const stamps = { createdAt: stamp, updatedAt: stamp };

  await model('Role').insertMany([
    { _id: ROLE_IDS.ADMIN, name: 'ADMIN', description: 'League administrator' },
    { _id: ROLE_IDS.EDITOR, name: 'EDITOR', description: 'Editor' },
    { _id: ROLE_IDS.MODERATOR, name: 'MODERATOR', description: 'Moderator' },
    { _id: ROLE_IDS.USER, name: 'USER', description: 'Player' },
  ]);

  const people: Person[] = SEED_PLAYERS.map((p, i) => ({
    ...p,
    id: oid(KIND.player, i + 1).toHexString(),
  }));

  await model('User').insertMany([
    {
      _id: ADMIN_UUID,
      name: 'Admin',
      surname: 'Dev',
      roles: [ROLE_IDS.ADMIN],
      ...stamps,
    },
    {
      _id: MODERATOR_UUID,
      name: 'Moderator',
      surname: 'Dev',
      roles: [ROLE_IDS.MODERATOR],
      ...stamps,
    },
    ...people.map((p, i) => ({
      _id: uuid(100 + i),
      name: p.name,
      surname: p.surname,
      country: ['LV', 'RU', 'GB', 'EE'][i % 4],
      birthDate: new Date(
        Date.UTC(1980 + (i % 22), (i * 5) % 12, 1 + (i % 27)),
      ),
      roles: [ROLE_IDS.USER],
      ...stamps,
    })),
  ]);

  const teams: [SeedTeam, SeedTeam] = [
    {
      id: oid(KIND.team, 1).toHexString(),
      name: 'BMW',
      color: EnumTeamColor.Yellow,
    },
    {
      id: oid(KIND.team, 2).toHexString(),
      name: 'HONDA',
      color: EnumTeamColor.Red,
    },
  ];
  await model('Team').insertMany(
    teams.map(t => ({
      _id: new Types.ObjectId(t.id),
      name: t.name,
      color: t.color,
      description: null,
      logo: null,
    })),
  );

  await model('Player').insertMany(
    people.map((p, i) => ({
      _id: new Types.ObjectId(p.id),
      nickname: p.nickname,
      number: ((i * 7) % 97) + 1,
      isCaptain: !!p.captain,
      position: p.position,
      positionDetail: seedDetail(p.id, p.position),
      status:
        p.injuredAfterWeek !== undefined
          ? EnumPlayerStatus.Injured
          : p.to === 2026
            ? EnumPlayerStatus.Active
            : p.to === 2025
              ? EnumPlayerStatus.Inactive
              : EnumPlayerStatus.Retired,
      user: uuid(100 + i),
      metadata: {},
      ...stamps,
    })),
  );

  // ---- Games: every Saturday of three seasons up to the anchor, and the next one ----
  const games: Record<string, unknown>[] = [];
  const played: {
    id: string;
    season: number;
    number: number;
    playedAt: Date;
  }[] = [];
  let gameIndex = 0;
  for (const season of SEED_SEASONS) {
    const next = saturdaysOfSeason(season).find(d => d > SEED_ANCHOR);
    saturdaysOfSeason(season).forEach((saturday, week) => {
      const number = week + 1;
      const isNext = next && saturday.getTime() === next.getTime();
      if (saturday > SEED_ANCHOR && !isNext) return;
      if (isNext && season !== SEED_SEASONS.at(-1)) return;

      gameIndex++;
      const id = oid(KIND.game, gameIndex);
      const playedAt = hours(saturday, 15);
      const isSkipped =
        season === SKIPPED_WEEK.season && number === SKIPPED_WEEK.number;
      const isDraft =
        season === DRAFT_GAME.season && number === DRAFT_GAME.number;
      const isRevoked =
        season === REVOKED_GAME.season && number === REVOKED_GAME.number;
      const status = isNext
        ? EnumGameStatus.New
        : isSkipped
          ? EnumGameStatus.Skipped
          : isDraft || isRevoked
            ? EnumGameStatus.Draft
            : EnumGameStatus.Published;

      const base = {
        _id: id,
        number,
        season,
        playedAt,
        status,
        teams: teams.map(t => ({ ...t, description: '', logo: '' })),
        kornatovskyLink: '',
        kornatovskyNote: '',
        description: '',
        version: 1,
        createdAt: isNext ? hours(SEED_ANCHOR, 9) : hours(playedAt, 6),
        updatedAt: isNext ? hours(SEED_ANCHOR, 9) : hours(playedAt, 6),
      };

      if (isNext || isSkipped) {
        games.push({
          ...base,
          statistics: [],
          description: isSkipped ? 'The pitch is closed, no game' : '',
        });
        return;
      }

      const rng = createRng(PRNG_SEED + season * 100 + number);
      const { statistics, events, halfTimeAfter, hasDual } = playGame(
        rng,
        people,
        teams,
        season,
        number,
      );
      const at = hours(playedAt, 6);
      const author = (isRevoked ? MODERATOR_UUID : ADMIN_UUID).toString();
      const confirmations = isDraft
        ? [{ accountId: ADMIN_UUID.toString(), at }]
        : isRevoked
          ? []
          : [
              { accountId: ADMIN_UUID.toString(), at },
              { accountId: MODERATOR_UUID.toString(), at: hours(at, 1) },
            ];
      games.push({
        ...base,
        statistics,
        // a transfer needs the goal order and the half-time (S10.118)
        ...(NO_EVENTS(season, number) && !hasDual
          ? {}
          : { events, halfTimeAfter }),
        kornatovskyLink:
          number % 3 === 0
            ? `https://sport.kornatovsky.lv/seed-${season}-${number}`
            : '',
        kornatovskyNote:
          number % 10 === 0 ? `${number} ТУР | BMW — HONDA\n\nWet pitch.` : '',
        confirmations,
        // The admin fills every game: the moderator is the one who did not
        // The moderator filled the revoked draft: it is "To confirm" for the admin
        ...(status === EnumGameStatus.New
          ? { editors: [] }
          : {
              editors: [author],
              createdBy: author,
            }),
        ...(isRevoked
          ? {
              revoked: {
                reason: 'Wrong goalkeeper in the second team',
                accountId: ADMIN_UUID.toString(),
                at: hours(at, 2),
              },
            }
          : {}),
      });
      if (status === EnumGameStatus.Published) {
        played.push({ id: id.toHexString(), season, number, playedAt });
      }
    });
  }
  await model('Game').insertMany(games);

  // ---- Comments of visitors and the moderation queue ----
  const commentRng = createRng(PRNG_SEED + 1);
  const commented = played.filter(g => g.season === 2026).slice(-12);
  const comments = Array.from({ length: 24 }, (_, i) => {
    const game = commented[i % commented.length];
    const createdAt = hours(game.playedAt, 8 + i);
    return {
      _id: oid(KIND.comment, i + 1),
      gameId: new Types.ObjectId(game.id),
      authorName: pick(commentRng, COMMENT_AUTHORS),
      text: pick(commentRng, COMMENT_TEXTS),
      status: i % 6 === 0 ? 'pending' : i === 9 ? 'rejected' : 'approved',
      createdAt,
      updatedAt: createdAt,
    };
  });
  await model('Comment').insertMany(comments);

  // ---- Photos: small generated PNGs, so the pages have something to show ----
  const mediaDir = resolve(
    options.mediaDir ?? process.env.MEDIA_DIR ?? './_media',
  );
  await mkdir(mediaDir, { recursive: true });
  const lastGames = played.slice(-4);
  const photos = [
    ...lastGames.map((g, i) => ({
      gameId: new Types.ObjectId(g.id),
      playerId: null,
      caption: `Game ${g.number}, season ${g.season}`,
      at: hours(g.playedAt, 10 + i),
    })),
    ...[0, 7].map((p, i) => ({
      gameId: null,
      playerId: new Types.ObjectId(people[p].id),
      caption: `${people[p].nickname}, portrait`,
      at: hours(SEED_ANCHOR, -48 - i),
    })),
  ];
  const media = [];
  for (const [i, photo] of photos.entries()) {
    const file = `seed-${String(i + 1).padStart(2, '0')}.png`;
    const png = makePng(320, 200, (x, y) => [
      (40 + i * 37 + (x >> 2)) % 256,
      (90 + i * 53 + (y >> 1)) % 256,
      (160 + i * 29 + ((x + y) >> 3)) % 256,
    ]);
    await writeFile(join(mediaDir, file), png);
    media.push({
      _id: oid(KIND.media, i + 1),
      file,
      mime: 'image/png',
      size: png.length,
      caption: photo.caption,
      gameId: photo.gameId,
      playerId: photo.playerId,
      createdAt: photo.at,
      updatedAt: photo.at,
    });
  }
  await model('Media').insertMany(media);

  // ---- Metadata: the code of the server calculates it, nothing is written by hand ----
  const migrations = app.get(MigrationsService, { strict: false });
  const report = await migrations.recalculateGames({ apply: true });
  const unexpected = report.skipped.filter(
    s =>
      !(
        (s.season === SKIPPED_WEEK.season &&
          s.number === SKIPPED_WEEK.number) ||
        (s.season === SEED_SEASONS.at(-1) &&
          games.some(
            g =>
              g.number === s.number &&
              g.season === s.season &&
              g.status === 'new',
          ))
      ),
  );
  if (unexpected.length || report.failedBatches.length) {
    throw new Error(
      `The seed produced a game the rules refuse: ${JSON.stringify({ unexpected, failed: report.failedBatches })}`,
    );
  }
  const check = await migrations.recalculateGames({ apply: false });
  if (check.gamesChanged || check.playersChanged) {
    throw new Error(
      'The metadata of the seed is not stable after the calculation',
    );
  }

  // The calculation touched `updatedAt` (the clock); the seed has no clock
  for (const name of ['Game', 'Player']) {
    await model(name).collection.updateMany({}, [
      { $set: { updatedAt: '$createdAt' } },
    ]);
  }

  const gamesByStatus: Record<string, number> = {};
  const seasons: Record<string, number> = {};
  for (const g of games as { status: string; season: number }[]) {
    gamesByStatus[g.status] = (gamesByStatus[g.status] ?? 0) + 1;
    seasons[g.season] = (seasons[g.season] ?? 0) + 1;
  }
  return {
    roles: 3,
    users: 2 + people.length,
    players: people.length,
    teams: teams.length,
    games: games.length,
    gamesByStatus,
    seasons,
    comments: comments.length,
    media: media.length,
    mediaDir,
    // No passwords and no emails (S8.19): "Dev sign-in" on the sign-in page
    note: `Dev sign-in: admin ${ADMIN_UUID}, moderator ${MODERATOR_UUID}, any user by id`,
  };
}
