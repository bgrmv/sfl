import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { calculateGameMetadata, saturdaysOfSeason } from '@sfl/domain';
import {
  EnumGameStatus,
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  EnumPlayerStatus,
  EnumTeamColor,
  goalHelpers,
  type GameEvent,
  type HalfPosition,
  detailsOf,
  isHalvesSeason,
  startingPosition,
  wholeGameHalves,
} from '@sfl/schemas';
import { resolve } from 'node:path';
import { Model, Types } from 'mongoose';
import { MigrationsService } from '../entities/migrations/migrations.service';
import {
  COMMENT_AUTHORS,
  COMMENT_TEXTS,
  SEED_PLAYERS,
  type SeedPlayer,
  type Tier,
} from './dev-seed.data';
import { seedMedia } from './dev-media';
import type { PictureSource } from './pictures';

/**
 * The seed never reads the clock: the league "today" is this day (a Friday, the day before
 * the 13th game of S26/27), so two runs on any day give the same database. S26/27 is the
 * first season with positions by halves, two goalkeepers, medals of MVP and the stories.
 */
export const SEED_ANCHOR = new Date(Date.UTC(2027, 1, 26));
export const SEED_SEASONS = [2024, 2025, 2026, 2027];
/** The season being played: its players are active, the next game is in it. */
const CURRENT_SEASON = SEED_SEASONS[SEED_SEASONS.length - 1];

const PRNG_SEED = 20261120;
const SKIPPED_WEEK = { season: 2025, number: 17 };
const DRAFT_GAME = { season: 2027, number: 12 };
const REVOKED_GAME = { season: 2027, number: 11 };
/** Confirmed by its creator, the admin: it waits for the vote of the moderator (S10.142). */
const REVIEW_GAME = { season: 2027, number: 10 };
/** Games of the oldest season have no order of the goals: the way old games are stored. */
const NO_EVENTS = (season: number, number: number) =>
  season === 2024 && number % 4 === 0;

/** Ids are counters, so the same document has the same id on every run. */
const KIND = {
  player: 1,
  team: 2,
  game: 3,
  comment: 4,
  media: 5,
  tag: 6,
} as const;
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
  'Notification',
  'OAuthState',
  'Player',
  'Role',
  'SeasonClosing',
  'Session',
  'Tag',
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
  mvpPlace: 1 | 2 | 3 | null;
  isDual: boolean;
  isCaptain: boolean;
  position: EnumPlayerPosition | null;
  positionDetail: EnumPlayerPositionDetail | null;
  halves: (HalfPosition | null)[];
  injuredInHalf: 1 | 2 | null;
};

/** What happens to a slot at half-time in a game S26/27 (GLOSSARY: Тайм, Травма). */
interface HalfPlan {
  /** The position of the 2nd half, when it differs from the 1st. */
  second?: HalfPosition;
  injured?: 1 | 2;
}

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

const fieldRoles = [Defender, Midfielder, Forward];

/** A direction of the role, or none; random, as an organizer enters it at half-time. */
function anyDetail(
  rng: Rng,
  role: EnumPlayerPosition,
): EnumPlayerPositionDetail | null {
  const details = detailsOf(role);
  const i = Math.floor(rng() * (details.length + 1));
  return details[i]?.code ?? null;
}

/**
 * The half-time of a game S26/27: some players change the role or the side, a team may
 * change its goalkeeper (the keeper goes out to the field), a player is injured in the 1st
 * half (he plays no more) or in the 2nd. Each team keeps exactly one goalkeeper in each half
 * (P-10, S10.130); a captain and a transfer are not touched.
 */
function planHalves(
  rng: Rng,
  roster: [Slot[], Slot[]],
  captains: Person[],
  dual: Slot | null,
  plans: Map<Slot, HalfPlan>,
  number: number,
) {
  // Some weeks always have the case, so a short season shows each of them
  roster.forEach((slots, t) => {
    const free = (s: Slot) =>
      s.person !== captains[t] &&
      s.person !== dual?.person &&
      s.position !== Goalkeeper &&
      !plans.has(s);
    const keeper = slots.find(s => s.position === Goalkeeper);

    // A new goalkeeper for the 2nd half
    const swap = rng();
    if (keeper && (swap < 0.25 || (t === 1 && number % 3 === 0))) {
      const candidates = slots.filter(free);
      if (candidates.length) {
        const next = pick(rng, candidates);
        const role = pick(rng, fieldRoles);
        plans.set(keeper, {
          second: { position: role, positionDetail: anyDetail(rng, role) },
        });
        plans.set(next, {
          second: { position: Goalkeeper, positionDetail: null },
        });
      }
    }

    // Another role or side after the break
    for (const slot of slots) {
      const roll = rng();
      if (!free(slot) || roll >= 0.15) continue;
      const role = rng() < 0.5 ? slot.position : pick(rng, fieldRoles);
      plans.set(slot, {
        second: { position: role, positionDetail: anyDetail(rng, role) },
      });
    }

    // Injuries: in the 1st half only in the first team, so his goals stay before the
    // half-time together with the 1st half of a transfer; in the 2nd half in any team
    const first = rng();
    if (t === 0 && (first < 0.2 || number % 4 === 1)) {
      const candidates = slots.filter(free);
      if (candidates.length) plans.set(pick(rng, candidates), { injured: 1 });
    }
    const second = rng();
    if (second < 0.15 || (t === 1 && number % 5 === 2)) {
      const candidates = slots.filter(free);
      if (candidates.length) plans.set(pick(rng, candidates), { injured: 2 });
    }
  });
}

/** Players, squads, goals in order and totals of one Saturday. */
function playGame(
  rng: Rng,
  people: Person[],
  teams: [SeedTeam, SeedTeam],
  season: number,
  number: number,
) {
  // Its own row of numbers: the attacks (S10.222) leave the rest of the league as it was
  const attackRng = createRng(PRNG_SEED + season * 100 + number + 1_000_000);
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
    (dualChance < 0.12 || (isHalvesSeason(season) && number % 4 === 2)) &&
    size >= 12 &&
    dualCandidates.length
      ? pick(rng, dualCandidates)
      : null;
  if (dual) roster[0].push({ ...dual });

  // S26/27: the halves have their own positions (S10.107), one goalkeeper in each team in
  // each half (S10.130), injuries in a half; older seasons play one position the whole game
  const plans = new Map<Slot, HalfPlan>();
  if (isHalvesSeason(season))
    planHalves(rng, roster, captains, dual, plans, number);
  const injuredFirst = (slot: Slot) => plans.get(slot)?.injured === 1;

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
      // Penalties and own goals are recorded from S26/27 only; a head goal always was
      const kind: GameEvent['kind'] = !isHalvesSeason(season)
        ? roll >= 0.03 && roll < 0.17
          ? 'head'
          : 'goal'
        : roll < 0.03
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
      // How the attack ended and who was the last on the ball or was fouled (S10.222)
      const attackers = roster[t].filter(s => s.person !== dual?.person);
      const attack: Pick<GameEvent, 'attack' | 'attackerId'> =
        kind === 'own' || kind === 'penalty'
          ? {
              attack: attackRng() < 0.35 ? 'head' : 'foot',
              attackerId: pick(attackRng, attackers).person.id,
            }
          : {};
      events.push({
        n: 0,
        kind,
        teamId: teams[t].id,
        authorId: author.person.id,
        assistIds,
        ...attack,
      });
    }
  };
  goalsOf(0);
  goalsOf(1);
  // A transfer plays the 1st half for the first team and the 2nd for the other (S10.118):
  // his goals for the first team go before the half-time, for the other after it. A player
  // injured in the 1st half (S26/27) plays only it: his goals go before the half-time too
  const shuffled = shuffle(rng, events);
  const rival = (teamId: string) =>
    teams[0].id === teamId ? teams[1].id : teams[0].id;
  const firstOnly = new Set(
    roster[0].filter(injuredFirst).map(s => `${s.person.id}|${teams[0].id}`),
  );
  if (dual) firstOnly.add(`${dual.person.id}|${teams[0].id}`);
  const secondOnly = new Set(dual ? [`${dual.person.id}|${teams[1].id}`] : []);
  const rowsOf = (e: GameEvent) => [
    `${e.authorId}|${e.kind === 'own' ? rival(e.teamId) : e.teamId}`,
    ...goalHelpers(e).map(id => `${id}|${e.teamId}`),
  ];
  const before = shuffled.filter(e => rowsOf(e).some(r => firstOnly.has(r)));
  const after = shuffled.filter(
    e => !before.includes(e) && rowsOf(e).some(r => secondOnly.has(r)),
  );
  const middle = shuffled.filter(
    e => !before.includes(e) && !after.includes(e),
  );
  const ordered = [...before, ...middle, ...after].map((event, i) => ({
    ...event,
    n: i + 1,
  }));
  // From S26/27 the half-time is always marked (P-01)
  const halfTimeAfter =
    dual || isHalvesSeason(season)
      ? before.length + Math.floor(middle.length / 2)
      : null;

  // The totals of the players come from the goals in order, so they always agree
  const statistics: Stat[] = ([0, 1] as const).flatMap(t =>
    roster[t].map(slot => {
      const { person, position, positionDetail } = slot;
      const plan = plans.get(slot) ?? {};
      const first: HalfPosition = {
        position,
        positionDetail: positionDetail ?? null,
      };
      // Both halves in one position before S26/27 (ADR 0031); a transfer plays one half
      // for each team; an injury in the 1st half ends the game
      const halves: (HalfPosition | null)[] =
        person === dual?.person
          ? t === 0
            ? [first, null]
            : [null, first]
          : plan.injured === 1
            ? [first, null]
            : plan.second
              ? [first, plan.second]
              : [...wholeGameHalves(position, positionDetail)];
      // The server writes the starting position from the halves; the seed writes the database
      const start = startingPosition(halves);
      return {
        playerId: person.id,
        teamId: teams[t].id,
        goalsByFoot: 0,
        goalsByHead: 0,
        goalsByPenalty: 0,
        goalsByOwn: 0,
        assists: 0,
        isMVP: false,
        mvpPlace: null,
        isDual: person === dual?.person,
        isCaptain: person === captains[t],
        position: start.position,
        positionDetail: start.positionDetail,
        halves,
        injuredInHalf: plan.injured ?? null,
      };
    }),
  );
  const rowOf = (playerId: string, teamId: string) =>
    statistics.find(s => s.playerId === playerId && s.teamId === teamId)!;
  const rivalOf = (teamId: string) =>
    teams[0].id === teamId ? teams[1].id : teams[0].id;
  for (const event of ordered) {
    for (const id of goalHelpers(event)) rowOf(id, event.teamId).assists++;
    if (event.kind === 'own') {
      rowOf(event.authorId, rivalOf(event.teamId)).goalsByOwn++;
      continue;
    }
    const scorer = rowOf(event.authorId, event.teamId);
    if (event.kind === 'head') scorer.goalsByHead++;
    else if (event.kind === 'penalty') scorer.goalsByPenalty++;
    else scorer.goalsByFoot++;
  }

  // MVP: the leaders by goals, else by assists (the domain finds them), and sometimes
  // the keeper of the winners, whom the organizer adds by hand
  const calc = calculateGameMetadata({
    teams: [{ id: teams[0].id }, { id: teams[1].id }],
    statistics,
    events: ordered,
    season,
    halfTimeAfter,
  });
  if (isHalvesSeason(season)) {
    // From S26/27 MVP is a medal given by hand (S10.101), required (S10.157): gold, silver and
    // bronze to the best by goals and assists, sometimes only gold
    const roll = rng();
    const medals = roll < 0.4 ? 1 : 3;
    const transfers = new Set(
      statistics.filter(s => s.isDual).map(s => s.playerId),
    );
    const best = statistics
      .filter(s => !transfers.has(s.playerId))
      .map(s => ({
        s,
        key:
          2 * (s.goalsByFoot + s.goalsByHead + s.goalsByPenalty) +
          s.assists +
          rng(),
      }))
      .sort((a, b) => b.key - a.key)
      .slice(0, medals);
    best.forEach(({ s }, i) => {
      s.mvpPlace = (i + 1) as 1 | 2 | 3;
      s.isMVP = true;
    });
    return { statistics, events: ordered, halfTimeAfter, hasDual: !!dual };
  }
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

/** Some stories are long: the game page shows only their beginning (S10.39). */
function storyOf(number: number): string {
  const short = `Game ${number}: rain at the start, sun after the break. Both keepers kept the score close until the last minutes.`;
  if (number % 4 !== 3) return short;
  return [
    short,
    'The first goal came from a corner: the ball stopped in a puddle, and only one player did not stop with it.',
    'After the break the wind changed, and so did the game. Three attacks in a row ended at the post, the fourth one did not. The captains argued about the half-time for longer than it lasted.',
    'The winner was scored in the last minute, when half of the players already looked for their jackets.',
  ].join('\n\n');
}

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
  videos: number;
  tags: number;
  avatars: number;
  drawnPictures: number;
  mediaDir: string;
  note: string;
}

export interface SeedOptions {
  /** Where the sample photos are written; `MEDIA_DIR` of the server by default. */
  mediaDir?: string;
  /** Sample pictures (`webPictures`); without it they are drawn: tests need no network. */
  pictures?: PictureSource;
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
      nickname: p.nickname,
      ...(p.surnameHidden ? { surnameHidden: true } : {}),
      ...(p.nicknameHidden ? { nicknameHidden: true } : {}),
      country: ['LV', 'RU', 'GB', 'EE'][i % 4],
      birthDate: new Date(
        Date.UTC(1980 + (i % 22), (i * 5) % 12, 1 + (i % 27)),
      ),
      // Three of four show the birthday, one of them with the age (S10.180)
      birthdayVisibility: (['day', 'age', 'day', 'hidden'] as const)[i % 4],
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
      number: ((i * 7) % 97) + 1,
      position: p.position,
      positionDetail: seedDetail(p.id, p.position),
      status:
        p.injuredAfterWeek !== undefined
          ? EnumPlayerStatus.Injured
          : p.to === CURRENT_SEASON
            ? EnumPlayerStatus.Active
            : p.to === CURRENT_SEASON - 1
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
      const isReview =
        season === REVIEW_GAME.season && number === REVIEW_GAME.number;
      const status = isNext
        ? EnumGameStatus.New
        : isSkipped
          ? EnumGameStatus.Skipped
          : isDraft || isRevoked
            ? EnumGameStatus.Draft
            : isReview
              ? EnumGameStatus.Review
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
          skipReason: isSkipped ? 'The pitch is closed' : '',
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
      // The draft waits for its open to-do item and the vote of its creator
      const confirmations = isReview
        ? [{ accountId: ADMIN_UUID.toString(), at }]
        : isDraft || isRevoked
          ? []
          : [
              { accountId: ADMIN_UUID.toString(), at },
              { accountId: MODERATOR_UUID.toString(), at: hours(at, 1) },
            ];
      games.push({
        ...base,
        statistics,
        // a transfer needs the goal order and the half-time (S10.118), S26/27 too (P-09)
        ...(NO_EVENTS(season, number) && !hasDual && !isHalvesSeason(season)
          ? {}
          : { events, halfTimeAfter }),
        kornatovskyLink:
          number % 3 === 0
            ? `https://sport.kornatovsky.lv/seed-${season}-${number}`
            : '',
        kornatovskyNote:
          number % 10 === 0 ? `${number} ТУР | BMW — HONDA\n\nWet pitch.` : '',
        confirmations,
        // S26/27: the story of the game with its author, an account of the seed (S10.132); the draft
        // has a note of the staff and a to-do list with one item done (S10.99)
        ...(isHalvesSeason(season) && number % 3 === 1
          ? {
              description: storyOf(number),
              storyAuthorId:
                number % 2
                  ? String(uuid(100 + (number % people.length)))
                  : null,
            }
          : {}),
        ...(isDraft
          ? {
              staffNote: 'Check the injury of the second half with the captain',
              todos: [
                {
                  id: 'seed-todo-1',
                  kind: 'question',
                  text: 'Ask the captains who kept the goal in the 2nd half',
                  step: 3,
                  place: 'Statistics · goalkeeper',
                  // About a player and about a goal (S10.100): their rows have a flag
                  playerId: statistics[0].playerId,
                  createdBy: ADMIN_UUID.toString(),
                  createdByName: 'Admin Dev',
                  createdAt: at,
                  doneBy: null,
                  doneByName: null,
                  doneAt: null,
                  replies: [
                    {
                      id: 'seed-reply-1',
                      text: 'The red captain says he did, from the 30th minute',
                      createdBy: MODERATOR_UUID.toString(),
                      createdByName: 'Moderator Dev',
                      createdAt: hours(at, 1),
                    },
                  ],
                },
                {
                  id: 'seed-todo-3',
                  kind: 'comment',
                  text: 'The penalty of the 1st half looks like a goal by foot',
                  step: 4,
                  place: 'Goal order · #1',
                  goal: 1,
                  createdBy: MODERATOR_UUID.toString(),
                  createdByName: 'Moderator Dev',
                  createdAt: at,
                  doneBy: null,
                  doneByName: null,
                  doneAt: null,
                  replies: [],
                },
                {
                  id: 'seed-todo-2',
                  kind: 'question',
                  text: 'Add the photo of the team',
                  place: '',
                  createdBy: MODERATOR_UUID.toString(),
                  createdByName: 'Moderator Dev',
                  createdAt: at,
                  doneBy: MODERATOR_UUID.toString(),
                  doneByName: 'Moderator Dev',
                  doneAt: hours(at, 1),
                  replies: [],
                },
              ],
            }
          : {}),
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
  const commented = played.filter(g => g.season === CURRENT_SEASON).slice(-12);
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

  // ---- Tags, photos, videos, avatars (S15.13) ----
  const mediaDir = resolve(
    options.mediaDir ?? process.env.MEDIA_DIR ?? './_media',
  );
  const squads = new Map(
    games.map(g => [
      String(g._id),
      (g.statistics as { playerId: unknown }[]).map(r => String(r.playerId)),
    ]),
  );
  const draft = games.find(
    g => g.season === DRAFT_GAME.season && g.number === DRAFT_GAME.number,
  )!;
  const album = await seedMedia(app, {
    people,
    played,
    draft: {
      ...DRAFT_GAME,
      id: String(draft._id),
      playedAt: draft.playedAt as Date,
    },
    squadOf: id => [...new Set(squads.get(id))],
    userId: i => uuid(100 + i),
    seasons: SEED_SEASONS,
    mediaDir,
    mediaId: i => oid(KIND.media, i),
    tagId: i => oid(KIND.tag, i),
    pictures: options.pictures,
  });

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
  // The games were not published one by one: their forecasts come from the migration (S10.148)
  await migrations.forecastBackfill({ apply: true });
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
    ...album,
    mediaDir,
    // No passwords and no emails (S8.19): "Dev sign-in" on the sign-in page
    note: `Dev sign-in: admin ${ADMIN_UUID}, moderator ${MODERATOR_UUID}, any user by id`,
  };
}
