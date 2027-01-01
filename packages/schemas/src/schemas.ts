// The shape of the API, declared once as zod schemas. The client and the
// server validate with the same code and take their types from here (z.infer).
// The words and the rules are the ones of GLOSSARY.md.
//
// `zod/mini`, not the classic `zod`: the classic API cannot be tree-shaken and
// would add about 90 kB (gzip) to the client bundle, mini about 7 kB.
import * as z from 'zod/mini';

import {
  EnumGameStatus,
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  EnumTeamColor,
  GAME_KINDS,
  GAME_LOOKS,
  type GameKind,
} from './enums.js';
import {
  halvesOf,
  isHalvesSeason,
  startingPosition,
  goalkeeperViolations,
  halvesViolations,
  earlierHalvesViolations,
  transferPlayerIds,
  HALVES_RULE_MESSAGES,
  type HalvesRule,
  type InjuredInHalf,
  type HalfPosition,
} from './halves.js';
import { isValidPosition } from './positions.js';

const text = z.string().check(z.trim());
/** `null` and a missing value become an empty string (the API never stores null text). */
const textOrEmpty = (max: number) =>
  z.pipe(
    z.nullish(z.string().check(z.maxLength(max))),
    z.transform(value => (value ?? '').trim()),
  );

// ---- Player statistic ------------------------------------------------------

const count = z.int().check(z.gte(0));

/**
 * What one player did in one game. A dual player has a row per team. `position` is
 * empty only in a game that is not published yet. Games saved before own goals
 * were counted have no `goalsByOwn`: it is 0.
 */
/** The season from which an MVP gets a medal: 2027 is S26/27 (S10.101). */
export const MVP_MEDALS_FROM_SEASON = 2027;
/** The places of the medals of MVP: 1 gold, 2 silver, 3 bronze. */
export const MVP_PLACES = [1, 2, 3] as const;
export type MvpPlace = (typeof MVP_PLACES)[number];
/** The names of the medals of MVP (GLOSSARY: MVP). */
export const MVP_MEDAL_NAMES: Record<MvpPlace, string> = {
  1: 'Gold',
  2: 'Silver',
  3: 'Bronze',
};

/** The position of a player in one half: the role and the direction inside it. */
export const halfPositionSchema = z
  .object({
    position: z.pipe(
      z.nullish(z.enum(EnumPlayerPosition)),
      z.transform(value => value ?? null),
    ),
    positionDetail: z.pipe(
      z.nullish(z.enum(EnumPlayerPositionDetail)),
      z.transform(value => value ?? null),
    ),
  })
  .check(
    z.refine(half => isValidPosition(half.position, half.positionDetail), {
      message: 'The direction does not belong to the role',
      path: ['positionDetail'],
    }),
  );

export const playerStatisticSchema = z
  .object({
    playerId: text,
    teamId: text,
    goalsByFoot: count,
    goalsByHead: count,
    goalsByOwn: z._default(count, 0),
    goalsByPenalty: count,
    assists: count,
    isMVP: z.boolean(),
    /**
     * The medal of an MVP from the season S26/27 (GLOSSARY: MVP, S10.101): 1 gold, 2 silver,
     * 3 bronze; empty for no medal and in the seasons before. A medal makes the player MVP.
     */
    mvpPlace: z.pipe(
      z.nullish(z.union([z.literal(1), z.literal(2), z.literal(3)])),
      z.transform(value => value ?? null),
    ),
    isDual: z.boolean(),
    isCaptain: z.boolean(),
    position: z.pipe(
      z.nullish(z.enum(EnumPlayerPosition)),
      z.transform(value => value ?? null),
    ),
    /** Direction inside the role (SEA, HOLD, CENTER, ATTACK, DUNE); optional, a goalkeeper has none. */
    positionDetail: z.pipe(
      z.nullish(z.enum(EnumPlayerPositionDetail)),
      z.transform(value => value ?? null),
    ),
    /**
     * The 1st and the 2nd half (ADR 0031, docs/specs/halves.md): the position in each, `null`
     * when the half was not played for this team. A row saved before the halves has none:
     * both halves are its `position`. `position` / `positionDetail` are the starting
     * position, derived from the halves when the row is read.
     */
    halves: z.optional(
      z.array(z.nullable(halfPositionSchema)).check(z.maxLength(2)),
    ),
    /** The half of the injury: 1, 2 (with an empty 2nd half: at half-time) or none. */
    injuredInHalf: z.pipe(
      z.nullish(z.union([z.literal(1), z.literal(2)])),
      z.transform(value => value ?? null),
    ),
  })
  .check(
    // A medal is an MVP: the counts of MVP stay right without a look at the medals
    z.overwrite(stat => (stat.mvpPlace ? { ...stat, isMVP: true } : stat)),
    z.refine(stat => isValidPosition(stat.position, stat.positionDetail), {
      message: 'The direction does not belong to the role',
      path: ['positionDetail'],
    }),
    // Both halves are always stored; the starting position comes from them (ADR 0031)
    z.overwrite(stat => {
      const halves = halvesOf(stat);
      return { ...stat, halves: [...halves], ...startingPosition(halves) };
    }),
  );

// ---- Team --------------------------------------------------------------------

// Responses use loose objects at run time: a field the schema does not know is
// kept, not dropped, so checking a response at the client boundary never loses
// data. The types come from the strict `*Shape` (a loose type has an index
// signature that spoils property access).

/** A team as the server sends it. */
export const teamShape = z.object({
  id: text,
  name: z.string(),
  color: z.enum(EnumTeamColor),
  description: z.nullish(z.string()),
  logo: z.nullish(z.string()),
});
export const teamSchema = z.looseObject(teamShape.shape);

/** The longest strings of a team (S13.7); the logo is an address of a picture. */
export const TEAM_NAME_MAX = 60;
export const TEAM_DESCRIPTION_MAX = 1000;
export const TEAM_LOGO_MAX = 2048;

const teamFields = {
  name: z.string().check(z.trim(), z.minLength(3), z.maxLength(TEAM_NAME_MAX)),
  color: z.enum(EnumTeamColor),
  description: textOrEmpty(TEAM_DESCRIPTION_MAX),
  logo: textOrEmpty(TEAM_LOGO_MAX),
};

/** A new team (`POST /teams`). */
export const teamInputSchema = z.object(teamFields);
/** A team inside a game: the same plus its id. */
export const teamInGameInputSchema = z.object({ id: text, ...teamFields });

// ---- Player ------------------------------------------------------------------

/**
 * The person behind a player. `id`, `email` and `hasGoogle` are sent to an ADMIN only, a hidden
 * `surname` to who opens the admin area (S10.95); everybody gets `name`, `nickname`, `initials`, `avatar` and an open `surname` (S8.10, S10.155, S10.168). The email is
 * the Google address the person signs in with (S8.19).
 */
export const playerUserShape = z.object({
  id: z.optional(z.string()),
  email: z.optional(z.string()),
  hasGoogle: z.optional(z.boolean()),
  name: z.optional(z.string()),
  surname: z.optional(z.string()),
  /** The nickname of the person (S10.155); absent for the site when it says a hidden surname (S10.95). */
  nickname: z.optional(z.string()),
  /** The surname is hidden on the site (S10.168); told only with the surname itself. */
  surnameHidden: z.optional(z.boolean()),
  /** The nickname is hidden on the site (S10.218); told only with the nickname itself. */
  nicknameHidden: z.optional(z.boolean()),
  avatar: z.optional(z.string()),
  /** `ИП`: the first letters of the name and the surname, shown without a picture (S13.10). */
  initials: z.optional(z.string()),
  /** The person has died (S8.32): the ribbon next to the name; for everybody. Absent: no. */
  deceased: z.optional(z.boolean()),
  /** In the archive (S8.32): not offered in the lists of choice; for the signed-in only. */
  archived: z.optional(z.boolean()),
  /** `1991-03-02`: only in the card of a player, for who keeps players (S10.106). */
  birthDate: z.optional(z.string()),
});
export const playerUserSchema = z.looseObject(playerUserShape.shape);

/**
 * The games of a person as a fan (S10.141, GLOSSARY: Болельщик), counted from the published
 * games: over the career and by season (the key is the end year of the season).
 */
export const fanTallySchema = z.object({
  career: z.int(),
  seasons: z.record(z.string(), z.int()),
});
export type FanTallyDTO = z.infer<typeof fanTallySchema>;

/** A place in the best fans (S10.141): the public name, the player, the games in the period. */
export const topFanSchema = z.object({
  userId: z.string(),
  name: z.string(),
  playerId: z.nullable(z.string()),
  games: z.int(),
  /** The person has died (S8.32). */
  deceased: z.optional(z.boolean()),
});
export const topFansSchema = z.array(topFanSchema);
export type TopFan = z.infer<typeof topFanSchema>;

/** `GET /users/top-fans`: over the career, or a season (its end year); 10 places by default, 100 at most. */
export const topFansQuerySchema = z.object({
  season: z.optional(
    z.string().check(z.regex(/^\d{4}$/, 'A season is its end year: 2027')),
  ),
  limit: z.optional(
    z.string().check(z.regex(/^(100|[1-9]\d?)$/, 'From 1 to 100 places')),
  ),
});
export type TopFansQuery = z.infer<typeof topFansQuerySchema>;

/** A player as the server sends it. */
export const playerShape = z.object({
  id: z.string(),
  /**
   * The name to show, made by the server (`displayNames` of `@sfl/domain`, S10.95): "Ivan Petrov",
   * "Ivan P." when the surname is hidden (S10.168), namesakes with the number.
   */
  displayName: z.string(),
  /** "Ivan Petrov": for the admin area, sent only to who opens it. */
  wholeName: z.optional(z.string()),
  number: z.optional(z.number()),
  avatar: z.optional(z.string()),
  /** The photo an admin set, `avatars/<key>` (S15.4): shown until the person has an own one. */
  photo: z.optional(z.string()),
  /** Tells namesakes apart; only for who keeps players (S10.106). */
  note: z.optional(z.string()),
  /** The first calendar year in the league; only for who keeps players (S10.184). */
  startYear: z.optional(z.number()),
  /** Fewer than five games so far (GLOSSARY «Новичок»), in answers with the statistics (S10.46). */
  newcomer: z.optional(z.boolean()),
  /** The seasons (end years) the player plays the captains tournament in (S10.138). */
  tournamentSeasons: z.optional(z.array(z.number())),
  /** The games the person of the player came to as a fan (S10.141); absent: none. */
  fanGames: z.optional(fanTallySchema),
  /** The tags of the player (S14.2). */
  tagIds: z.optional(z.array(z.string())),
  user: playerUserShape,
});
export const playerSchema = z.looseObject({
  ...playerShape.shape,
  user: playerUserSchema,
});
export const playersSchema = z.array(playerSchema);

/** The entrants of the captains tournament of a season (S10.138): `GET /players/tournament/:season`. */
export const tournamentEntrantsSchema = z.object({
  season: z.int(),
  playerIds: z.array(z.string()),
  /** The pairs of the organizer's calendar by the ids of the players, the first draft first. */
  calendar: z._default(
    z.array(
      z.object({ number: z.int(), first: z.string(), second: z.string() }),
    ),
    [],
  ),
  /** Names of the calendar that match no player; for the staff only (S10.95). */
  unknown: z.optional(z.array(z.string())),
});
export type TournamentEntrants = z.infer<typeof tournamentEntrantsSchema>;

// ---- Statistics of a period (S10.30) -----------------------------------------

/** A round: the season as its end year and the week, `2027-4` is S26/27, week 4. */
const roundText = z
  .string()
  .check(
    z.regex(/^\d{4}-\d{1,2}$/, 'A round is the season and the week: 2027-4'),
  );

/** `GET /stats/players`: from one round to another; an end left out is the first or the last game. */
export const statsRangeQuerySchema = z.object({
  from: z.optional(roundText),
  to: z.optional(roundText),
  /** `1`: count the drafts too, for those who confirm games; ignored for anyone else. */
  drafts: z.optional(z.literal('1')),
});

/**
 * The answer of a period: the rounds it covers (`null` without games), the number of games
 * and of those with the positional system (from S26/27), the players with `metadata.byRange`
 * and `metadata.byPrevious` (`null`: no game before the last one).
 */
export const statsRangeSchema = z.object({
  from: z.nullable(z.string()),
  to: z.nullable(z.string()),
  /** The round before the last game of the period; `metadata.byPrevious` is the table up to it. */
  previous: z.nullable(z.string()),
  games: z.number(),
  /** How many of `games` are drafts: a preview for the staff, never the ranking; 0 for anyone else. */
  drafts: z.number(),
  /** Every published game of the league, oldest first: the pickers «from game … to game»; a draft is marked. */
  rounds: z.array(
    z.object({
      season: z.number(),
      number: z.number(),
      date: z.string(),
      draft: z.optional(z.boolean()),
    }),
  ),
  positionalGames: z.number(),
  players: z.array(
    z.looseObject({
      ...playerShape.shape,
      user: playerUserSchema,
      /** Played a published game in the last six months, whatever the period (GLOSSARY «Активный игрок»). */
      active: z.boolean(),
      /** The role he started with most often in the period; `null` without games of S26/27. */
      mainRole: z.nullable(z.string()),
      /** The side of that role he started on most often (`SEA`…); `null` without one. */
      mainSide: z.nullable(z.string()),
    }),
  ),
});

/** `GET /stats/players/:id/games`: the season as its end year, `2027` is S26/27. */
export const playerSeasonGamesQuerySchema = z.object({
  season: z
    .string()
    .check(z.regex(/^\d{4}$/, 'A season is its end year: 2027')),
});

/** The points of one game in one rating system and its outcome (GLOSSARY «Исход»). */
const gamePointsSchema = z.object({
  totalPoints: z.number(),
  outcome: z.enum(['W', 'D', 'L', 'I', '?']),
});

/** The published games of a player in a season, by number (S10.163). */
export const playerSeasonGamesSchema = z.object({
  season: z.number(),
  /** The last published game of the season, whoever played it; 0 without games. */
  lastNumber: z.number(),
  games: z.array(
    z.object({
      id: z.string(),
      number: z.number(),
      ancient: gamePointsSchema,
      /** `null` before S26/27: the season has no positional system. */
      positional: z.nullable(gamePointsSchema),
    }),
  ),
});

/** `GET /stats/players/:id/profile`: a season as its end year, or `all` for the career. */
export const playerProfileQuerySchema = z.object({
  season: z
    .string()
    .check(z.regex(/^(\d{4}|all)$/, 'A season is its end year, 2027, or all')),
});

/** Games and their outcomes; an injury or an unknown outcome is only in `games`. */
const recordShape = {
  games: z.number(),
  won: z.number(),
  draws: z.number(),
  lost: z.number(),
};
export const playerRecordSchema = z.object(recordShape);

/** The outcomes of the player in the games with another one. */
export const playerPairSchema = z.object({
  playerId: z.string(),
  ...recordShape,
});

/** An axis of the radar: 1 is the best of the league (GLOSSARY «Стиль игры»). */
export const playerStyleAxisSchema = z.object({
  axis: z.enum(['goals', 'assists', 'headers', 'wins', 'mvp', 'presence']),
  value: z.number(),
  average: z.number(),
});

const systemProfileSchema = z.object({
  style: z.array(playerStyleAxisSchema),
  opponents: z.array(playerPairSchema),
  allies: z.array(playerPairSchema),
  /** The colours of the teams: BMW is yellow, HONDA is red. */
  colors: z.object({ yellow: playerRecordSchema, red: playerRecordSchema }),
});

/** How a player plays, by the published games of a season or the career (S10.58). */
export const playerProfileSchema = z.object({
  /** The starting roles, the most often first; empty without games of S26/27. */
  positions: z.array(z.object({ role: z.string(), games: z.number() })),
  ancient: systemProfileSchema,
  /** `null` without games of S26/27: there is no positional system before. */
  positional: z.nullable(systemProfileSchema),
});

/** `GET /stats/compare`: two players and a season as its end year, or `all` for the career. */
export const playersCompareQuerySchema = z
  .object({
    a: z.string().check(z.regex(/^[0-9a-f]{24}$/i, 'Not an id')),
    b: z.string().check(z.regex(/^[0-9a-f]{24}$/i, 'Not an id')),
    season: playerProfileQuerySchema.shape.season,
  })
  .check(
    z.refine(q => q.a.toLowerCase() !== q.b.toLowerCase(), {
      path: ['b'],
      error: 'Two different players are needed',
    }),
  );

/** A game both players were in; `scoreA` is of the team of the first, `scoreB` of its rival. */
export const meetingGameSchema = z.object({
  id: z.string(),
  season: z.number(),
  number: z.number(),
  playedAt: z.string(),
  together: z.boolean(),
  scoreA: z.number(),
  scoreB: z.number(),
});

/** The games a player captained: with the first draft and with the second. */
export const captainResultsSchema = z.object({
  first: playerRecordSchema,
  second: playerRecordSchema,
  goalsFor: z.number(),
  goalsAgainst: z.number(),
});

/** The records are from the side of the first player, by the score of the game. */
export const systemComparisonSchema = z.object({
  /** The radar of both, as on their own pages; empty for one who has no games. */
  style: z.object({
    a: z.array(playerStyleAxisSchema),
    b: z.array(playerStyleAxisSchema),
  }),
  against: playerRecordSchema,
  together: playerRecordSchema,
  /** The last five, the newest first. */
  last: z.array(meetingGameSchema),
  captains: z.object({
    meetings: playerRecordSchema,
    last: z.array(meetingGameSchema),
    a: captainResultsSchema,
    b: captainResultsSchema,
  }),
});

/** Two players in the published games of a season or the career (S10.59). */
export const playersCompareSchema = z.object({
  ancient: systemComparisonSchema,
  /** `null` without games of S26/27: there is no positional system before. */
  positional: z.nullable(systemComparisonSchema),
});

/** `GET /stats/seasons`: the published games of a season by the draft that won (S10.193). */
export const seasonDraftsSchema = z.object({
  /** The end year of the season. */
  season: z.number(),
  first: z.number(),
  draws: z.number(),
  second: z.number(),
});
export const seasonsDraftsSchema = z.array(seasonDraftsSchema);

/**
 * What the edit dialog of a player changes (S3.16). The form checks it with
 * `validateStandardSchema`; the messages are the ones shown under the field.
 */
export const playerEditFormSchema = z.object({
  /** Empty: none, it is not required (S10.218). */
  nickname: z.string().check(z.trim()),
  number: z
    .int('Number is from 1 to 999')
    .check(
      z.gte(1, 'Number is from 1 to 999'),
      z.lte(999, 'Number is from 1 to 999'),
    ),
  user: z.object({
    // Empty: no account yet. The person signs in with Google under this address (S8.19)
    email: z.union([
      z.literal(''),
      z.email('Enter a valid email').check(z.trim(), z.toLowerCase()),
    ]),
    name: text,
    surname: text,
  }),
});
export type PlayerEditForm = z.infer<typeof playerEditFormSchema>;

/** The longest note of a player (S10.106). */
export const PLAYER_NOTE_MAX = 500;
/** The oldest games of the league are of 1980: nobody started earlier (S10.184). */
export const PLAYER_START_YEAR_MIN = 1980;

// ---- Media (photos, S10.19) --------------------------------------------------

/** Types of photo the API accepts; the server checks the bytes, not the name. */
export const MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
/** The largest photo, in bytes: a photo of 48 MP straight from a phone. */
export const MEDIA_MAX_BYTES = 20 * 1024 * 1024;
/** Ten minutes compressed by the script take up to 200 MB (S15.20). */
export const VIDEO_MAX_BYTES = 250 * 1024 * 1024;
/** The largest GIF: the server makes a small animated WebP of it (S15.23). */
export const GIF_MAX_BYTES = 10 * 1024 * 1024;
/** The moving preview of a video: the script makes some 400 KB (S15.22). */
export const MOTION_MAX_BYTES = 2 * 1024 * 1024;
/** How much video of one game the owner agreed to, in seconds: more is a warning, not a refusal. */
export const VIDEO_GAME_SECONDS = 600;
/** From here on it is time to decide on a larger disk (S15.20). */
export const MEDIA_WARN_BYTES = 20 * 1024 ** 3;
/** The copies of a photo, by the long side (S15.2). */
export const MEDIA_SIZES = [320, 640, 1280, 2560] as const;
/** The squares of an avatar (S15.4). */
export const AVATAR_SIZES = [64, 128, 256, 512] as const;
export const MEDIA_PLAYERS_MAX = 40;
/** A page of the album: 60 by default, 200 at most. */
export const MEDIA_PAGE_MAX = 200;
export const MEDIA_BULK_MAX = 200;

const objectIdText = z.string().check(z.regex(/^[0-9a-f]{24}$/i, 'Not an id'));

/**
 * A photo or a video as the server sends it (S15.3). The copies are at
 * `GET /media/:id/file?size=`. A video has its picture there and is itself either `videoId` of YouTube
 * or, with `source: 'upload'`, the file at `GET /media/:id/video`.
 */
export const mediaShape = z.object({
  id: z.string(),
  kind: z.enum(['photo', 'video']),
  source: z.enum(['upload', 'youtube']),
  status: z.enum(['published', 'hidden']),
  caption: z.string(),
  /** The season (end year); `null`: the year is unknown. */
  season: z.nullable(z.number()),
  takenAt: z.nullable(z.string()),
  gameId: z.nullable(z.string()),
  /** The number of that game now, read with the file: with the season it is its tag (S15.26). */
  gameNumber: z.optional(z.nullable(z.int())),
  playerIds: z.array(z.string()),
  /** The tags of the photo (S14.2). */
  tagIds: z.array(z.string()),
  /** From the smallest; `size` is the step to ask for, the rest is the real size. */
  variants: z.array(
    z.object({ size: z.number(), width: z.number(), height: z.number() }),
  ),
  videoId: z.nullable(z.string()),
  /** The length of an uploaded video in seconds (S15.20). */
  duration: z.optional(z.number()),
  /** It moves at `GET /media/:id/motion`: the preview of a video (S15.22), or a GIF (S15.23). */
  motion: z.optional(z.boolean()),
  createdAt: z.nullable(z.string()),
  /** Chosen as the preview of its game (S15.21); at most one in a game. */
  cover: z.optional(z.boolean()),
  /** The number in the album of its game, once a person has put it in order (S15.24). */
  place: z.optional(z.int()),
  /** Opens the file of a photo that is not public; only for who keeps the photos. */
  key: z.optional(z.string()),
  /** The same file was there already: this is the old record, nothing was added. */
  duplicate: z.optional(z.boolean()),
});
export const mediaSchema = z.looseObject(mediaShape.shape);
export const mediasSchema = z.array(mediaSchema);

/** How many games `GET /media/covers` answers at once: a season has 53 Saturdays at most. */
export const MEDIA_COVERS_MAX = 60;
/** `GET /media/covers`: the preview of each game that has photos or videos (S15.21). */
export const mediaCoversSchema = z.array(
  z.object({
    gameId: z.string(),
    photos: z.int(),
    videos: z.int(),
    /** The chosen one, else the first photo, else the first video. */
    cover: mediaSchema,
  }),
);

const captionText = z
  .string()
  .check(z.trim(), z.maxLength(200, 'The caption is up to 200 characters'));
const mediaSeason = z
  .int()
  .check(z.gte(1990, 'From 1990'), z.lte(2100, 'Up to 2100'));
const mediaPlayers = z
  .array(objectIdText)
  .check(z.maxLength(MEDIA_PLAYERS_MAX));

/**
 * What goes with the file (`POST /media`, multipart: strings, lists by commas, an empty string
 * means "none") and, with `cover`, changes it (`PATCH /media/:id`). With a game the season is the game's.
 */
export const mediaInputSchema = z.object({
  caption: z.optional(captionText),
  gameId: z.optional(z.nullable(objectIdText)),
  season: z.optional(z.nullable(mediaSeason)),
  playerIds: z.optional(mediaPlayers),
  status: z.optional(z.enum(['published', 'hidden'])),
});

/** `PATCH /media/:id`: what a record can be changed to; `cover` makes it the preview of its game. */
export const mediaPatchSchema = z.object({
  ...mediaInputSchema.shape,
  cover: z.optional(z.boolean()),
});

/** `POST /media/youtube`: a video by its address (S15.6). */
export const youtubeInputSchema = z.object({
  ...mediaInputSchema.shape,
  url: z.string().check(z.maxLength(300)),
});

/** `PATCH /media/bulk`: players and tags are added to what is there, the rest is replaced (S15.10). */
export const mediaBulkSchema = z.object({
  ids: z.array(objectIdText).check(z.minLength(1), z.maxLength(MEDIA_BULK_MAX)),
  gameId: z.optional(z.nullable(objectIdText)),
  season: z.optional(z.nullable(mediaSeason)),
  status: z.optional(z.enum(['published', 'hidden'])),
  addPlayerIds: z.optional(mediaPlayers),
  addTags: z.optional(
    z
      .array(z.string().check(z.trim(), z.minLength(1), z.maxLength(80)))
      .check(z.maxLength(20)),
  ),
});

const mediaOrderIds = z
  .array(objectIdText)
  .check(z.minLength(1), z.maxLength(MEDIA_PAGE_MAX));
/** `PUT /media/order`: the whole album of a game in the order a person chose (S15.24). */
export const mediaOrderSchema = z.object({
  gameId: objectIdText,
  /** The order the person saw: another one on the server means somebody changed it meanwhile. */
  was: mediaOrderIds,
  /** The same ids in the new order; `null`: by the time they were taken again. */
  ids: z.nullable(mediaOrderIds),
});

/** `GET /media/folders`: the virtual folders of the album, the newest season first (S15.9). */
export const mediaFoldersSchema = z.array(
  z.object({
    /** `null`: the year is unknown. */
    season: z.nullable(z.number()),
    total: z.int(),
    /** Photos of the season without a game. */
    noGame: z.int(),
    games: z.array(
      z.object({ gameId: z.string(), number: z.number(), total: z.int() }),
    ),
  }),
);

/** `GET /media/albums`: a page of albums, and how many files of each stand in its row (S15.32). */
export const MEDIA_ALBUMS_MAX = 50;
export const MEDIA_ALBUM_ROW = 8;

/** What an album says about its game: enough for the score with the names of the captains. */
const albumGameSchema = z.object({
  id: z.string(),
  number: z.int(),
  season: z.int(),
  status: z.enum(EnumGameStatus),
  teams: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.optional(z.nullable(z.string())),
    }),
  ),
  /** Only the captains. */
  statistics: z.array(
    z.object({
      playerId: z.string(),
      teamId: z.string(),
      isCaptain: z.boolean(),
    }),
  ),
  metadata: z.object({
    scoreFirstDraft: z.optional(z.number()),
    scoreSecondDraft: z.optional(z.number()),
    captainFirstDraft: z.optional(z.nullable(z.string())),
  }),
});

/**
 * An album: the files of a game, else of a day, else, when the day is unknown, of a season. The
 * numbers and `ids` are of the files that fit the filters.
 */
export const mediaAlbumSchema = z.object({
  /** `game:<id>`, `day:2026-07-12`, `season:2026` or `unknown`. */
  key: z.string(),
  gameId: z.nullable(z.string()),
  /** `null`: the game is not in the base any more, or there is none. */
  game: z.nullable(albumGameSchema),
  season: z.nullable(z.int()),
  /** `YYYY-MM-DD`: of the game, else the day of the photos; `null`: unknown. */
  day: z.nullable(z.string()),
  photos: z.int(),
  videos: z.int(),
  hidden: z.int(),
  untagged: z.int(),
  ids: z.array(z.string()),
  /** The first of them, for the row. */
  items: z.array(mediaSchema),
});
export const mediaAlbumsSchema = z.object({
  /** How many albums and files fit the filters. */
  total: z.int(),
  files: z.int(),
  albums: z.array(mediaAlbumSchema),
});

/** `GET /media/summary`: what waits for who keeps the photos, and the space on the disk. */
export const mediaSummarySchema = z.object({
  total: z.int(),
  published: z.int(),
  hidden: z.int(),
  untagged: z.int(),
  /** How much the files take, and the most they may. */
  bytes: z.number(),
  limit: z.number(),
});

// ---- Dumps of the database (S6.12) ---------------------------------------------

export const BACKUP_REASONS = [
  'schedule',
  'manual',
  'predeploy',
  'premigration',
] as const;
export type BackupReason = (typeof BACKUP_REASONS)[number];

/** The manifest beside an archive; no value of the database is in it. */
export const backupDumpSchema = z.object({
  name: z.string(),
  at: z.string(),
  reason: z.enum(BACKUP_REASONS),
  /** Bytes of the encrypted archive; 0: there is no file. */
  size: z.number(),
  sha256: z.string(),
  /** Documents by collection: of the restored copy, of the database when the check did not run. */
  collections: z.record(z.string(), z.int()),
  /** The copy was restored and its counts match the database. */
  verified: z.boolean(),
  error: z.optional(z.string()),
});
export type BackupDump = z.infer<typeof backupDumpSchema>;

/** `GET /backups`: the state and the dumps, the newest first. */
export const backupStatusSchema = z.object({
  enabled: z.boolean(),
  running: z.boolean(),
  nextAt: z.nullable(z.string()),
  verifiedAt: z.nullable(z.string()),
  /** No checked dump in the last 26 hours. */
  stale: z.boolean(),
  lastError: z.nullable(z.object({ at: z.string(), text: z.string() })),
  /** Bytes the dumps take, and what is free on their disk. */
  used: z.number(),
  free: z.number(),
  dumps: z.array(backupDumpSchema),
});
export type BackupStatus = z.infer<typeof backupStatusSchema>;

// ---- The server (S9.3) ---------------------------------------------------------

const fileSum = z.object({ files: z.int(), bytes: z.number() });

/** `GET /server/status`: the whole machine now, not only the container. Sizes in bytes. */
export const serverStatusSchema = z.object({
  at: z.string(),
  /** How long the machine is on, in seconds. */
  uptime: z.number(),
  cpu: z.object({
    cores: z.int(),
    /** 0..100, over the last moment. */
    used: z.number(),
    /** Processes that want the processor, over 1, 5 and 15 minutes. */
    load: z.array(z.number()),
  }),
  memory: z.object({ total: z.number(), used: z.number() }),
  /** The process of the site: its memory, the most it may take (`null`: no limit), its age. */
  app: z.object({
    memory: z.number(),
    limit: z.nullable(z.number()),
    uptime: z.number(),
  }),
  /** `used` and `free` as in `df`: together less than `total`, the system keeps a reserve. */
  disk: z.object({ total: z.number(), used: z.number(), free: z.number() }),
  /** The files of the site on that disk, and the most the album may take. */
  media: z.object({
    /** The one folder that is counted (`MEDIA_DIR`). */
    dir: z.string(),
    /** The photos as uploaded, and their copies. */
    originals: fileSum,
    copies: fileSum,
    /** The videos and their pictures. */
    videos: fileSum,
    avatars: fileSum,
    /** Files no photo of the album knows. */
    unknown: fileSum,
    limit: z.number(),
  }),
  /** `null`: the database did not tell. */
  database: z.nullable(z.object({ storage: z.number(), indexes: z.number() })),
});

export const SERVER_RANGES = ['hour', 'day', 'week', 'month'] as const;

/** `GET /server/history`: each value is the highest of its interval, the oldest first. */
export const serverHistorySchema = z.object({
  /** The length of an interval in minutes: a longer distance between points is a gap. */
  step: z.int(),
  points: z.array(
    z.object({
      at: z.string(),
      /** Shares of the machine, 0..100. */
      cpu: z.number(),
      memory: z.number(),
      disk: z.number(),
      /** Bytes a second: the network of the site, the disk of the whole machine. */
      netIn: z.number(),
      netOut: z.number(),
      diskRead: z.number(),
      diskWrite: z.number(),
    }),
  ),
});

// ---- Visit statistics (S9.4, ADR 0046) ------------------------------------------

/** What is counted: a section, never which player, game or tag was opened in it. */
export const VISIT_SECTIONS = [
  'home',
  'games',
  'game',
  'players',
  'player',
  'stats',
  'captains',
  'compare',
  'seasons',
  'calendar',
  'history',
  'media',
  'tags',
  'rules',
  'scoring',
  'vote',
  'suggest',
  'releases',
  'privacy',
  'profile',
  'notifications',
] as const;
export type VisitSection = (typeof VISIT_SECTIONS)[number];

/** The longest time one message may add: a forged one cannot spoil a month. */
export const VISIT_MAX_SECONDS = 30 * 60;

/** `POST /visits`: nothing here tells who it was. Unknown fields are refused. */
export const visitInputSchema = z.strictObject({
  section: z.enum(VISIT_SECTIONS),
  /** `false`: more time of an opening that is already counted. */
  opened: z.boolean(),
  seconds: z.int().check(z.gte(0), z.lte(VISIT_MAX_SECONDS)),
});

export const VISIT_RANGES = ['week', 'month', 'quarter', 'year'] as const;

/** `GET /visits`: only sums. */
export const visitsReportSchema = z.object({
  /** Sections somebody opened in the range, the most opened first. */
  sections: z.array(
    z.object({
      section: z.enum(VISIT_SECTIONS),
      opens: z.int(),
      seconds: z.int(),
    }),
  ),
  /** Every day of the range, the oldest first, `YYYY-MM-DD` by the clock of the league. */
  days: z.array(z.object({ day: z.string(), opens: z.int() })),
  /** Signed-in people by the date of their last visit; it does not depend on the range. */
  people: z.object({ week: z.int(), month: z.int() }),
});

/** The square cut from a photo for an avatar: shares of its width, height and short side (S15.4). */
export const cropSchema = z.object({
  x: z.number().check(z.gte(0), z.lte(1)),
  y: z.number().check(z.gte(0), z.lte(1)),
  size: z.number().check(z.gt(0), z.lte(1)),
});
export type CropInput = z.infer<typeof cropSchema>;
/** Goes with the file of an avatar; `mediaId`: a photo of the album instead of a file. */
export const avatarInputSchema = z.object({
  crop: z.optional(cropSchema),
  mediaId: z.optional(objectIdText),
});
export type AvatarInput = z.infer<typeof avatarInputSchema>;

// ---- Tags (S14.2, ADR 0033) ----------------------------------------------------

/** The most tags of one game, player or photo. */
export const TAGS_MAX = 20;
export const TAG_DESCRIPTION_MAX = 200;

/** Where a tag is used: what a visitor may see, or everything for who keeps the tags. */
export const tagCountsSchema = z.object({
  games: z.int(),
  players: z.int(),
  media: z.int(),
});

export const tagShape = z.object({
  id: z.string(),
  /** `lastGameOfTheSeason`; shown with `#`. */
  label: z.string(),
  /** The label without case: the address of the page of the tag. */
  slug: z.string(),
  /** Other names that lead to the tag: synonyms and the names of merged tags. */
  aliases: z.array(z.string()),
  description: z.string(),
  counts: tagCountsSchema,
});
export const tagSchema = z.looseObject(tagShape.shape);
export const tagsSchema = z.array(tagSchema);

/** `GET /tags/:slug`: everything a visitor finds by the tag, the newest first. */
export const tagPageSchema = z.looseObject({
  tag: tagSchema,
  games: z.array(
    z.looseObject({
      id: z.string(),
      number: z.number(),
      season: z.number(),
      playedAt: z.string(),
      /** The two teams as the page names them, with the goals of each. */
      teams: z.array(
        z.looseObject({
          name: z.string(),
          color: z.string(),
          goals: z.nullable(z.number()),
        }),
      ),
    }),
  ),
  players: z.array(z.looseObject({ id: z.string(), displayName: z.string() })),
  media: z.array(mediaSchema),
});

const tagText = z.string().check(z.trim(), z.minLength(1), z.maxLength(80));

/** The whole list of the tags of a game, a player or a photo: a new name makes a new tag. */
export const tagListInputSchema = z.object({
  labels: z
    .array(tagText)
    .check(z.maxLength(TAGS_MAX, `Up to ${TAGS_MAX} tags`)),
});

/** `POST /tags` and `PATCH /tags/:id`. */
export const tagInputSchema = z.object({
  label: tagText,
  aliases: z.optional(z.array(tagText).check(z.maxLength(TAGS_MAX))),
  description: z.optional(
    z.string().check(z.trim(), z.maxLength(TAG_DESCRIPTION_MAX)),
  ),
});
export const tagPatchSchema = z.partial(tagInputSchema);

/** `POST /tags/:id/merge`: the tag `:id` goes into this one. */
export const tagMergeSchema = z.object({ into: objectIdText });

// ---- Comments on a game (S10.22) -----------------------------------------------

export const COMMENT_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

/** A comment as the server sends it: no email, no id of the author. */
export const commentShape = z.object({
  id: z.string(),
  gameId: z.string(),
  name: z.string(),
  text: z.string(),
  status: z.enum(COMMENT_STATUSES),
  createdAt: z.optional(z.string()),
  /** The player of the author, if he is one: the page takes the hint at the name from him (S10.95). */
  playerId: z.optional(z.string()),
  /** The author has died (S8.32). */
  deceased: z.optional(z.boolean()),
});
export const commentSchema = z.looseObject(commentShape.shape);
export const commentsSchema = z.array(commentSchema);

/** The longest comment, in characters. */
export const COMMENT_TEXT_MAX = 1000;

/**
 * What a signed-in person sends (S10.92): the name comes from the profile. There
 * is no "site" field: on the reference site it only attracted spam. The text is
 * plain text, the page never turns it into links.
 */
export const commentInputSchema = z.object({
  gameId: objectIdText,
  text: z
    .string()
    .check(
      z.trim(),
      z.minLength(2, 'Write a comment'),
      z.maxLength(COMMENT_TEXT_MAX, 'The comment is up to 1000 characters'),
    ),
});

/** What the moderator sends: the verdict and, if wanted, why. */
export const commentModerationSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reason: z.optional(
    z
      .string()
      .check(z.trim(), z.maxLength(200, 'The reason is up to 200 characters')),
  ),
});

/** Why the automatic stage marked a comment (S10.92). */
export const COMMENT_FLAGS = ['link', 'long', 'repeat', 'rate'] as const;
export const COMMENT_STAGES = ['auto', 'moderator'] as const;

/** One step of the check: the stage, its verdict, who and why. */
export const commentReviewStepSchema = z.object({
  stage: z.enum(COMMENT_STAGES),
  status: z.enum(COMMENT_STATUSES),
  at: z.string(),
  by: z.optional(z.string()),
  reason: z.optional(z.string()),
  flags: z.optional(z.array(z.enum(COMMENT_FLAGS))),
});

/** A comment in the queue of the moderator: where it waits and why it was marked. */
export const commentInQueueSchema = z.looseObject({
  ...commentShape.shape,
  /** The account of the author, for the moderator only; none for old guest comments. */
  authorId: z.optional(z.string()),
  stage: z.enum(COMMENT_STAGES),
  flags: z.array(z.enum(COMMENT_FLAGS)),
  review: z.array(commentReviewStepSchema),
});
export const commentsQueueSchema = z.array(commentInQueueSchema);

// ---- Game --------------------------------------------------------------------

// ---- The order of the goals (S10.27) ---------------------------------------------

export const GAME_EVENT_KINDS = ['goal', 'head', 'penalty', 'own'] as const;
export type GameEventKind = (typeof GAME_EVENT_KINDS)[number];

/** How the attack before a penalty or an own goal ended (S10.222). */
export const GOAL_ATTACKS = ['foot', 'head'] as const;
export type GoalAttack = (typeof GOAL_ATTACKS)[number];
/** The goals that do not tell by their kind how the attack ended. */
export const hasAttack = (kind: GameEventKind) =>
  kind === 'penalty' || kind === 'own';

/**
 * One goal in the order it was scored: `n` from 1; `teamId` is the team the goal
 * counts for (for an own goal the team of the rivals of the author); `assistIds`
 * are the assisters (up to 3), for an own goal the participants (up to 4). An assist
 * before a goal by head weighs 2 (GLOSSARY).
 *
 * A penalty and an own goal also say how the attack ended, `attack`, and who touched the ball
 * last or was fouled, `attackerId` (S10.222). One saved without `attack` weighs 1, and the
 * people of such an own goal have no assists.
 */
export const gameEventSchema = z.object({
  n: z.int().check(z.gte(1)),
  kind: z.enum(GAME_EVENT_KINDS),
  teamId: text,
  authorId: text,
  assistIds: z.array(text).check(z.maxLength(4)),
  attack: z.optional(z.enum(GOAL_ATTACKS)),
  attackerId: z.optional(text),
});
export type GameEvent = z.infer<typeof gameEventSchema>;

type IdLike = string | { toString(): string };

/**
 * Everyone who gets an assist for a goal (GLOSSARY: «Передача»): the assisters, and with a known
 * attack also who touched the ball last before an own goal or was fouled before a penalty. The
 * fouled player who takes the penalty himself is its scorer only.
 */
export function goalHelpers(event: {
  kind: GameEventKind;
  authorId: IdLike;
  assistIds: readonly IdLike[];
  attack?: GoalAttack;
  attackerId?: IdLike;
}): string[] {
  const { kind, attack, attackerId } = event;
  if (kind === 'own' && !attack) return [];
  const passers = event.assistIds.map(String);
  const attacker =
    hasAttack(kind) && attack && attackerId ? String(attackerId) : null;
  return attacker && attacker !== String(event.authorId)
    ? [attacker, ...passers]
    : passers;
}

/** A confirmation of a draft: who and when. The public answer has no confirmations. */
export const gameConfirmationShape = z.object({
  accountId: z.optional(z.string()),
  /** Who confirmed, by name; a confirmation made before the names has none. */
  name: z.optional(z.string()),
  at: z.string(),
});

/** The longest item of the to-do list of a game (S10.99). */
export const GAME_TODO_MAX = 500;
/** The most replies under one item (S10.157). */
export const GAME_TODO_REPLIES_MAX = 50;
/** A question or a comment; both stop the confirmation. */
export const GAME_TODO_KINDS = ['question', 'comment'] as const;
export type GameTodoKind = (typeof GAME_TODO_KINDS)[number];
/** The steps of the match wizard an item points to: 0 is Game, 7 is Review. */
export const GAME_TODO_LAST_STEP = 7;

/** A reply under an item of the to-do list (S10.157): a flat list, the oldest first. */
export const gameTodoReplyShape = z.object({
  id: z.string(),
  text: z.string(),
  createdBy: z.string(),
  createdByName: z._default(z.string(), ''),
  createdAt: z.string(),
});
export type GameTodoReply = z.infer<typeof gameTodoReplyShape>;

/**
 * An item of the to-do list of a game (GLOSSARY: Чек-лист игры, S10.99): a question or a
 * comment of who fills or checks the game. Open items stop the confirmation. Only for the
 * people who edit or confirm games; never public.
 */
export const gameTodoShape = z.object({
  id: z.string(),
  /** An item saved before S10.157 has no kind: a question. */
  kind: z._default(z.enum(GAME_TODO_KINDS), 'question'),
  text: z.string(),
  /** The step of the wizard it is about; absent: the whole game. */
  step: z.optional(z.int()),
  /** Where exactly, as words: "Goals · #2", "Draft · Kaspars". */
  place: z._default(z.string(), ''),
  /** The player it is about (S10.100). */
  playerId: z.optional(z.string()),
  /** The goal it is about: its number in the order of the goals when the item was written. */
  goal: z.optional(z.int()),
  createdBy: z.string(),
  createdByName: z._default(z.string(), ''),
  createdAt: z.string(),
  doneBy: z.nullish(z.string()),
  doneByName: z.nullish(z.string()),
  doneAt: z.nullish(z.string()),
  /** Why the admin closed the item of somebody else. */
  doneReason: z.nullish(z.string()),
  replies: z._default(z.array(gameTodoReplyShape), []),
});
export type GameTodo = z.infer<typeof gameTodoShape>;

const todoText = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, 'Write a question or a comment'),
    z.maxLength(GAME_TODO_MAX, `Up to ${GAME_TODO_MAX} characters`),
  );
const todoStep = z.int().check(z.gte(0), z.lte(GAME_TODO_LAST_STEP));
const todoPlace = text.check(z.maxLength(80));

/** `POST /games/:id/todos`: a new open item, about the game, a player or a goal (S10.100). */
export const gameTodoInputSchema = z
  .object({
    kind: z._default(z.enum(GAME_TODO_KINDS), 'question'),
    text: todoText,
    step: z.optional(todoStep),
    place: z._default(todoPlace, ''),
    playerId: z.optional(objectIdText),
    goal: z.optional(z.int().check(z.gte(1))),
  })
  .check(
    z.refine(todo => todo.playerId === undefined || todo.goal === undefined, {
      message: 'An item is about a player or a goal, not both',
    }),
  );
export type GameTodoInput = z.input<typeof gameTodoInputSchema>;

/** `POST /games/:id/todos/:todoId/replies`: a reply under an open item. */
export const gameTodoReplyInputSchema = z.object({ text: todoText });
export type GameTodoReplyInput = z.input<typeof gameTodoReplyInputSchema>;

/**
 * `PATCH /games/:id/todos/:todoId`: close or open it again, or change its words. The `reason` is
 * for the admin who closes or opens the item of somebody else (S10.157).
 */
export const gameTodoPatchSchema = z
  .object({
    text: z.optional(todoText),
    done: z.optional(z.boolean()),
    reason: z.optional(todoText),
  })
  .check(
    z.refine(patch => patch.text !== undefined || patch.done !== undefined, {
      message: 'Give the text or done',
    }),
  );
export type GameTodoPatch = z.input<typeof gameTodoPatchSchema>;

// ---- The fans of a game (S10.141) ------------------------------------------

/**
 * A fan as the server sends it (GLOSSARY: Болельщик): a person of the site, named for each
 * answer: "Anna O." (S10.95). `playerId` links to the page of the player.
 */
export const gameFanSchema = z.object({
  /** The account: only for the staff, a visitor gets the name (S13.7). */
  userId: z.optional(z.string()),
  name: z.string(),
  playerId: z.nullable(z.string()),
  /** The person has died (S8.32). */
  deceased: z.optional(z.boolean()),
});
export type GameFan = z.infer<typeof gameFanSchema>;

/**
 * An invited player of a friendly game (S10.229, GLOSSARY: Приглашённый игрок): a person who is no
 * player of the league. `id` stands in the rows of the statistics as the id of a player does.
 */
export const invitedPlayerSchema = z.object({
  id: z.string(),
  /** The account: only for the staff. */
  userId: z.optional(z.string()),
  name: z.string(),
  /** The player he has become since; the game stays outside his numbers. */
  playerId: z.nullable(z.string()),
  deceased: z.optional(z.boolean()),
});
export type InvitedPlayer = z.infer<typeof invitedPlayerSchema>;
/** More people than two teams have. */
const INVITED_MAX = 60;
const invitedInput = z
  .array(
    z.object({
      id: z.string().check(z.regex(/^[0-9a-f]{24}$/)),
      userId: z.uuid(),
    }),
  )
  .check(z.maxLength(INVITED_MAX));

/**
 * Who may be chosen as a fan in the wizard (`GET /users/fan-options`): players, signed-in users
 * and fans. `recent`: a fan of a published game in the last six months.
 */
export const fanOptionSchema = z.object({
  userId: z.string(),
  label: z.string(),
  playerId: z.nullable(z.string()),
  /** What the person is besides: `player`, `user` or `fan` (written down as a fan only). */
  kind: z.enum(['player', 'user', 'fan']),
  recent: z.boolean(),
});
export const fanOptionsSchema = z.array(fanOptionSchema);
export type FanOption = z.infer<typeof fanOptionSchema>;

/** The longest first name or surname of a new fan. */
export const FAN_NAME_MAX = 60;
const fanNamePart = (what: string) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, `${what} is required`),
      z.maxLength(FAN_NAME_MAX, `${what} is up to ${FAN_NAME_MAX} characters`),
    );

/** A new fan (`POST /users/fans`): a person without a sign-in, written down once. */
export const fanInputSchema = z.object({
  name: fanNamePart('First name'),
  surname: fanNamePart('Surname'),
});
export type FanInput = z.infer<typeof fanInputSchema>;

const percentPair = z.tuple([
  z.int().check(z.gte(1), z.lte(99)),
  z.int().check(z.gte(1), z.lte(99)),
]);
const numberPair = z.tuple([z.number(), z.number()]);
const systemForecastSchema = z.object({
  /** The forecast by the games before it: the previous season and this one (S10.236). */
  expected: percentPair,
  /** The points the teams made in the game, on the same curve. */
  real: percentPair,
  /** The points of the teams: what was expected and what they made. */
  points: z.optional(z.object({ expected: numberPair, real: numberPair })),
  /** The squads before the game, per game; absent while nobody has played. */
  squads: z.optional(
    z.object({
      goals: numberPair,
      conceded: numberPair,
      plusMinus: numberPair,
      balance: numberPair,
    }),
  ),
});
export type SystemForecast = z.infer<typeof systemForecastSchema>;
/**
 * The forecast of a published game (GLOSSARY: Прогноз, S10.148), in the order of its teams.
 * Stored in the game and counted again when a game before it changes (S10.236); the positional
 * system from S26/27.
 */
export const gameForecastSchema = z.object({
  ancient: systemForecastSchema,
  positional: z.optional(systemForecastSchema),
  /** The percent ANCIENT gave the winner by the score; absent for a draw. */
  winnerExpected: z.optional(z.int().check(z.gte(1), z.lte(99))),
});
export type GameForecast = z.infer<typeof gameForecastSchema>;

/** A captain before a game, in one scoring system (GLOSSARY: Очки капитана). */
const captainSideSchema = z.object({
  /** The published games before it that the system counts, and the points in them. */
  games: z.int(),
  points: z.number(),
  /** The part of them where he led a team. */
  captainGames: z.int(),
  captainPoints: z.number(),
  won: z.int(),
  draws: z.int(),
  lost: z.int(),
  /** The percent of won games as captain. */
  rate: z.int(),
  /** The last outcomes, the newest last. */
  form: z.array(z.enum(['W', 'D', 'L', 'I', '?'])),
  winStreak: z.int(),
});
export type CaptainSide = z.infer<typeof captainSideSchema>;

const systemDuelSchema = z.object({
  /** The captain of the first team; `null`: he has no published games before it. */
  a: z.nullable(captainSideSchema),
  b: z.nullable(captainSideSchema),
  /** Разница капитанов: the points of captain of the first minus the second. */
  difference: z.nullable(z.number()),
  meetings: z.object({
    games: z.int(),
    aWins: z.int(),
    draws: z.int(),
    bWins: z.int(),
  }),
});
export type SystemDuel = z.infer<typeof systemDuelSchema>;

/**
 * The captains of a published game, or of a game still ahead, face to face (S10.149). Of a game
 * that is not published nothing else is told: no squads, no notes.
 */
export const gameDuelSchema = z.object({
  season: z.int(),
  number: z.int(),
  playedAt: z.string(),
  /** Not published and not played yet: the announcement. */
  upcoming: z.boolean(),
  captains: z.tuple([
    z.object({ playerId: z.string(), color: z.enum(EnumTeamColor) }),
    z.object({ playerId: z.string(), color: z.enum(EnumTeamColor) }),
  ]),
  ancient: systemDuelSchema,
  /** From S26/27. */
  positional: z.optional(systemDuelSchema),
  /** The forecast of a game ahead, once both squads are there. */
  expected: z.optional(
    z.object({ ancient: percentPair, positional: z.optional(percentPair) }),
  ),
});
export type GameDuel = z.infer<typeof gameDuelSchema>;
/** `GET /games/duel`; `null`: no such game, or nothing to tell about it yet. */
export const gameDuelAnswerSchema = z.object({
  duel: z.nullable(gameDuelSchema),
});
export type GameDuelAnswer = z.infer<typeof gameDuelAnswerSchema>;

/** Checked at run time; the type stays `any`: the domain package describes the metadata. */
const gameMetadataSchema: z.ZodMiniType<any> = z.catchall(
  z.object({ forecast: z.optional(gameForecastSchema) }),
  z.any(),
);

/**
 * A game as the server sends it. Dates are ISO strings on the wire. `metadata`
 * is calculated by the server; only the forecast in it is described, the rest is `any`.
 */
export const gameShape = z.object({
  id: z.string(),
  /** A friendly game counts for nothing (S10.227); a game without a kind is of the league. */
  kind: z.optional(z.enum(GAME_KINDS)),
  /** The dress of the card and the page (S10.230); a game without a look is plain. */
  look: z.optional(z.enum(GAME_LOOKS)),
  /** The week of the season; of a friendly game its day, `20261231`. */
  number: z.number(),
  season: z.number(),
  playedAt: z.string(),
  createdAt: z.optional(z.string()),
  updatedAt: z.optional(z.string()),
  status: z.enum(EnumGameStatus),
  teams: z.array(teamShape),
  // Only for admins and moderators (S10.35, S10.54)
  version: z.optional(z.number()),
  lock: z.nullish(z.looseObject({ name: z.string(), expiresAt: z.string() })),
  confirmations: z.optional(z.array(gameConfirmationShape)),
  /** Who saved the game: at least one confirming person is not among them. */
  editors: z.optional(z.array(z.string())),
  /** Who created the game; set once. */
  createdBy: z.optional(z.string()),
  /** The checker whose change made a draft of a game on review: he may send it back (S10.158). */
  returnedBy: z.nullish(z.string()),
  revoked: z.optional(z.looseObject({ reason: z.string(), at: z.string() })),
  /** The to-do list (S10.99): only for who edits or confirms games. */
  todos: z.optional(z.array(gameTodoShape)),
  statistics: z.array(playerStatisticSchema),
  /** The order of the goals; absent in a game whose order is not known. */
  events: z.optional(z.array(gameEventSchema)),
  /** The half-time divider (S10.104): how many goals of the order were before the break. */
  halfTimeAfter: z.nullish(z.int()),
  /** The final score written down for the check of the table (S10.85): only for the staff. */
  finalScore: z.nullish(z.array(z.nullable(z.int()))),
  /** The round review on sport.kornatovsky.lv (GLOSSARY: Обзор тура, S10.98). */
  kornatovskyLink: z._default(z.string(), ''),
  /** The whole text of the review, plain text. */
  kornatovskyNote: z._default(z.string(), ''),
  /** The story of the game: emotions, a text commentary (S10.39); not the review. */
  description: z._default(z.string(), ''),
  /** The account that wrote the story (S10.132), only for the staff; none when nobody signed it. */
  storyAuthorId: z.nullish(z.string()),
  /**
   * Its name as the server makes it from the profile ("Ivo Petrov", `visitorName`),
   * "Former user" for a deleted account; empty without an author.
   */
  storyAuthor: z._default(z.string(), ''),
  /** The player of the author, if he is one: the page takes the hint at the name from him (S10.95). */
  storyAuthorPlayerId: z.optional(z.string()),
  /** The author of the story is a fan of this game (S10.141): the scarf next to the name. */
  storyAuthorFan: z.optional(z.boolean()),
  /** The author of the story has died (S8.32). */
  storyAuthorDeceased: z.optional(z.boolean()),
  /**
   * A note of the staff while the game is filled (S10.103): never published, sent only to who
   * works with drafts. Not `note`: the migration `round-review` removes an old `note`.
   */
  staffNote: z.optional(z.string()),
  /** Why there was no game that week (S10.32): only in a skipped week, empty without a reason. */
  skipReason: z.optional(z.string()),
  /** The accounts of the fans as the game keeps them (S10.141): only for the staff. */
  fanIds: z.optional(z.array(z.string())),
  /** The fans of the game: public, they count for nothing. */
  fans: z.optional(z.array(gameFanSchema)),
  /** The invited players of a friendly game (S10.229): public by name. */
  invited: z.optional(z.array(invitedPlayerSchema)),
  /** The tags of the game (S14.2): the ids, the names are in `GET /tags`. */
  tagIds: z.optional(z.array(z.string())),
  metadata: z.optional(gameMetadataSchema),
});
export const gameSchema = z.looseObject({
  ...gameShape.shape,
  teams: z.array(teamSchema),
  statistics: z.array(z.looseObject(playerStatisticSchema.shape)),
});
export const gamesSchema = z.array(gameSchema);

// ---- The history of a game (S10.158, GLOSSARY: Версия матча) ----------------

const gameChangeValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.object({
    kind: z.enum(GAME_EVENT_KINDS),
    teamId: z.string(),
    authorId: z.string(),
    assistIds: z.array(z.string()),
    attack: z.optional(z.enum(GOAL_ATTACKS)),
    attackerId: z.optional(z.string()),
  }),
  z.null(),
]);
/**
 * One change of a game: the field and its place (a player, a team, a goal of the order), was, is.
 * A long text and the fans have no values, only the fact.
 */
export const gameChangeSchema = z.object({
  field: z.string(),
  playerId: z.optional(z.string()),
  teamId: z.optional(z.string()),
  goal: z.optional(z.int()),
  before: gameChangeValueSchema,
  after: gameChangeValueSchema,
});
export type GameChangeDTO = z.infer<typeof gameChangeSchema>;

/** `GET /games/:id/history`: the versions, the oldest first; none in a game not saved since. */
export const gameHistorySchema = z.object({
  versions: z.array(
    z.object({
      n: z.int(),
      /** The account; `null`: the game as it was before its history began. */
      by: z.nullable(z.string()),
      name: z.string(),
      startedAt: z.string(),
      at: z.string(),
      /** Against the version before; `null` for the first one kept. */
      changes: z.nullable(z.array(gameChangeSchema)),
    }),
  ),
  /** The version the person who asks voted for last. */
  votedFor: z.nullable(z.int()),
  /** What changed since that vote, each with the version that changed it last. */
  since: z.nullable(
    z.array(z.object({ ...gameChangeSchema.shape, n: z.int() })),
  ),
});
export type GameHistoryDTO = z.infer<typeof gameHistorySchema>;

// ---- Notifications (S10.159) ------------------------------------------------

/** The folders of the page, in its order. */
export const NOTIFICATION_FOLDERS = [
  'waiting',
  'questions',
  'changes',
  'published',
] as const;
export type NotificationFolder = (typeof NOTIFICATION_FOLDERS)[number];

/** The folder of every kind (GLOSSARY: Уведомление): a new kind or folder is a line here. */
export const NOTIFICATION_KIND_FOLDERS = {
  confirm: 'waiting',
  returned: 'waiting',
  question: 'questions',
  reply: 'questions',
  closed: 'questions',
  changed: 'changes',
  'vote-lost': 'changes',
  published: 'published',
  revoked: 'published',
} as const satisfies Record<string, NotificationFolder>;
export type NotificationKind = keyof typeof NOTIFICATION_KIND_FOLDERS;
export const NOTIFICATION_KINDS = Object.keys(NOTIFICATION_KIND_FOLDERS) as [
  NotificationKind,
  ...NotificationKind[],
];

/** One notification: a line for the person, the kind and the game. */
export const notificationSchema = z.object({
  id: z.string(),
  kind: z.enum(NOTIFICATION_KINDS),
  game: z.object({ id: z.string(), number: z.number(), season: z.number() }),
  /** Who did it last, by name. */
  by: z.string(),
  /** How many times since it was read last. */
  count: z.int(),
  at: z.string(),
  read: z.boolean(),
});
export type NotificationDTO = z.infer<typeof notificationSchema>;

/** `GET /notifications`: a portion, the newest first; `next` asks for the following one. */
export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  next: z.nullable(z.string()),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;

/** `GET /notifications/counts`: the unread ones, in all and by folder. */
export const notificationCountsSchema = z.object({
  total: z.int(),
  folders: z.object({
    waiting: z.int(),
    questions: z.int(),
    changes: z.int(),
    published: z.int(),
  }),
});
export type NotificationCounts = z.infer<typeof notificationCountsSchema>;

/**
 * `POST /notifications/read`: everything of a folder, or of all without one. What came after
 * `until`, the time of the newest line on the screen, stays unread.
 */
export const notificationReadAllSchema = z.object({
  folder: z.optional(z.enum(NOTIFICATION_FOLDERS)),
  until: z.optional(z.iso.datetime()),
});
export type NotificationReadAll = z.infer<typeof notificationReadAllSchema>;

/** `GET /games/missing`: the past Saturdays that wait for their game, by season. */
export const missingGamesSchema = z.object({
  total: z.int().check(z.gte(0)),
  seasons: z.array(
    z.object({
      season: z.int(),
      numbers: z.array(z.int().check(z.gte(1), z.lte(53))),
    }),
  ),
});
export type MissingGames = z.infer<typeof missingGamesSchema>;

/** The filters of the queue of old games (S10.40), as `GET /games/queue/weeks?show=` names them. */
export const QUEUE_SHOWS = [
  'waiting',
  'note',
  'no-note',
  'started',
  'processed',
] as const;
const queueCounts = {
  waiting: z.int(),
  started: z.int(),
  published: z.int(),
  skipped: z.int(),
};
const queueWeekShape = {
  season: z.int(),
  number: z.int().check(z.gte(1), z.lte(53)),
};
/** `GET /games/queue`: how much of the past Saturdays is processed (GLOSSARY: Очередь обработки). */
export const processQueueSchema = z.object({
  ...queueCounts,
  total: z.int(),
  withNote: z.int(),
  archive: z.int(),
  seasons: z.array(z.object({ season: z.int(), ...queueCounts })),
  next: z.nullable(z.object(queueWeekShape)),
});
export type ProcessQueue = z.infer<typeof processQueueSchema>;
/** `GET /games/queue/weeks`: a portion of the queue, the newest week first. */
export const queueWeeksSchema = z.object({
  total: z.int(),
  weeks: z.array(
    z.object({
      ...queueWeekShape,
      state: z.enum(['waiting', 'started', 'published', 'skipped']),
      gameId: z.nullable(z.string()),
      /** The beginning of the note, in one line; empty without one. */
      note: z.string(),
    }),
  ),
});
export type QueueWeeks = z.infer<typeof queueWeeksSchema>;

/** The only site a round review may come from (GLOSSARY: Обзор тура). */
export const REVIEW_HOST = 'sport.kornatovsky.lv';
/** The longest text of a review: a whole page with the totals of the season fits. */
export const REVIEW_NOTE_MAX = 20000;
/** The longest story of a game (S10.39). */
export const STORY_MAX = 5000;
/** An account a story may be signed by (S10.132): `GET /users/story-authors`. */
export const storyAuthorOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
});
export const storyAuthorOptionsSchema = z.array(storyAuthorOptionSchema);
export type StoryAuthorOption = z.infer<typeof storyAuthorOptionSchema>;
/** The longest note of the staff on a game (S10.103): a pasted page fits. */
export const STAFF_NOTE_MAX = 20000;

/** The longest public reason of a skipped week (S10.32): one line. */
export const SKIP_REASON_MAX = 200;
/** `GET /games/skipped?season=`: the weeks without a game, for everybody; the oldest first. */
export const skippedWeekSchema = z.object({
  season: z.int(),
  number: z.int(),
  /** Empty when nobody wrote it. */
  reason: z.string(),
});
export const skippedWeeksSchema = z.array(skippedWeekSchema);
export type SkippedWeek = z.infer<typeof skippedWeekSchema>;

/** Why the link of a round review is refused, or null; an empty link is fine. */
export function reviewLinkProblem(link: string): string | null {
  const value = link.trim();
  if (!value) return null;
  if (!value.startsWith('https://')) return 'The link starts with https://';
  let host: string;
  try {
    host = new URL(value).hostname;
  } catch {
    return 'This is not a link';
  }
  return host === REVIEW_HOST ? null : `The link leads to ${REVIEW_HOST}`;
}

/** A score as people write it: two digits are more than any game had. */
const writtenScore = z.nullable(z.int().check(z.gte(0), z.lte(99)));

/** The weeks of a season; the number of a friendly game is its day, `20261231` (S10.227). */
const MAX_WEEK = 53;
const MAX_DAY_NUMBER = 99991231;

const gameInputFields = {
  /** Chosen when the game is created; it does not change. */
  kind: z.optional(z.enum(GAME_KINDS)),
  number: z.int().check(z.gte(1), z.lte(MAX_DAY_NUMBER)),
  season: z.int().check(z.gte(2010)),
  playedAt: z.pipe(
    z.iso.datetime({ offset: true }),
    z.transform(value => new Date(value)),
  ),
  status: z.enum(EnumGameStatus),
  teams: z.tuple([teamInGameInputSchema, teamInGameInputSchema]),
  kornatovskyLink: z._default(
    text.check(
      z.refine(value => !reviewLinkProblem(value), {
        message: `The link leads to https://${REVIEW_HOST}`,
      }),
    ),
    '',
  ),
  kornatovskyNote: z._default(text.check(z.maxLength(REVIEW_NOTE_MAX)), ''),
  description: z._default(text.check(z.maxLength(STORY_MAX)), ''),
  /** The account that wrote the story (S10.132): a user id; null takes the author away. */
  storyAuthorId: z.pipe(
    z.nullish(z.uuid()),
    z.transform(value => value ?? null),
  ),
  staffNote: z._default(text.check(z.maxLength(STAFF_NOTE_MAX)), ''),
  /** The look (S10.230); left out, a save keeps the stored one. */
  look: z.optional(z.enum(GAME_LOOKS)),
  /** Why there is no game that week (S10.32): public; kept only in a skipped week. */
  skipReason: z._default(text.check(z.maxLength(SKIP_REASON_MAX)), ''),
  /** The fans (S10.141): accounts of the site; left out, a save keeps the stored ones. */
  fanIds: z.optional(z.array(z.uuid())),
  /** The invited players of a friendly game (S10.229); left out, a patch keeps the stored ones. */
  invited: z.optional(invitedInput),
  statistics: z.array(playerStatisticSchema),
  events: z.optional(z.array(gameEventSchema)),
  /** The half-time divider (S10.104): goals before the break; required to publish (S10.225). */
  halfTimeAfter: z.pipe(
    z.nullish(z.int().check(z.gte(0))),
    z.transform(value => value ?? null),
  ),
  /**
   * The final score as it is written on the field, in the order of the teams (GLOSSARY: Сверка
   * счёта, S10.85); `null` for a team that is not checked. It is not the score of the game.
   */
  finalScore: z.pipe(
    z.nullish(z.tuple([writtenScore, writtenScore])),
    z.transform(value => (value?.some(score => score !== null) ? value : null)),
  ),
};

export type GameToCheck = {
  status: EnumGameStatus;
  /** A friendly game has no positions, no half-time and no order of the goals (S10.227). */
  kind?: GameKind;
  /** The medals of MVP are checked only when the season is known. */
  season?: number;
  teams: { id: string }[];
  /** The half-time divider: goals before the break (S10.104). */
  halfTimeAfter?: number | null;
  /** The order of the goals; a published game with goals needs all of it (P-09). */
  events?: readonly unknown[] | null;
  /** The fans (S10.141): not in the squads, each once. */
  fanIds?: readonly string[] | null;
  statistics: {
    playerId: string;
    teamId: string;
    isCaptain: boolean;
    isMVP?: boolean;
    mvpPlace?: MvpPlace | null;
    position?: EnumPlayerPosition | null;
    positionDetail?: EnumPlayerPositionDetail | null;
    halves?: readonly (HalfPosition | null)[] | null;
    injuredInHalf?: InjuredInHalf | null;
    goalsByFoot?: number;
    goalsByHead?: number;
    goalsByPenalty?: number;
    goalsByOwn?: number;
  }[];
};

/**
 * Rules of a game that depend on several fields (GLOSSARY: Captain, Position,
 * Game status). The messages are shown to the user; the client form uses the
 * same rules through `gameRuleViolations`.
 */
export const GAME_RULE_MESSAGES = {
  captain: 'Each team needs exactly one captain',
  'captain-transfer': 'A captain cannot be a transfer player',
  team: 'A statistic refers to a team that is not in the game',
  'mvp-season': 'MVP medals are given from the season S26/27',
  'mvp-place': 'Each medal of MVP goes to one player',
  'mvp-missing': 'From the season S26/27 a game needs an MVP',
  'fan-twice': 'A fan is named once in a game',
  ...HALVES_RULE_MESSAGES,
} as const;

export type GameRule = keyof typeof GAME_RULE_MESSAGES;
/** The checks of the halves are game rules too (docs/specs/halves.md, P-01…P-09). */
export type { HalvesRule };

/** One broken rule and what it is about: the team or the player. */
export interface GameRuleViolation {
  rule: GameRule;
  teamId?: string;
  playerId?: string;
  /** P-10: the half without exactly one goalkeeper, and how many the team has in it. */
  half?: 1 | 2;
  count?: number;
  /** The fan named twice (S10.141). */
  fanId?: string;
}

/** Every place where a game breaks a rule; empty when the game is fine. */
export function gameRuleViolations(game: GameToCheck): GameRuleViolation[] {
  const violations: GameRuleViolation[] = [];

  // A skipped week has no game to check
  if (game.status === EnumGameStatus.Skipped) {
    return violations;
  }

  // A new game without statistics is only its date and its note (S10.40): no squads yet
  const noteOnly =
    game.status === EnumGameStatus.New && !game.statistics.length;
  for (const team of noteOnly ? [] : game.teams) {
    const captains = new Set(
      game.statistics
        .filter(stat => stat.isCaptain && stat.teamId === team.id)
        .map(stat => stat.playerId),
    );
    if (captains.size !== 1) {
      violations.push({ rule: 'captain', teamId: team.id });
    }
  }

  for (const stat of game.statistics) {
    if (!game.teams.some(team => team.id === stat.teamId)) {
      violations.push({ rule: 'team', playerId: stat.playerId });
    }
  }

  // A captain plays the whole game for his team: he is never a transfer (owner 2026-12-21, S10.117)
  const transfers = transferPlayerIds(game.statistics);
  for (const stat of game.statistics) {
    if (stat.isCaptain && transfers.has(stat.playerId)) {
      violations.push({ rule: 'captain-transfer', playerId: stat.playerId });
    }
  }

  // MVP medals (S10.101): from the season S26/27, one player for each
  const medals = game.statistics.filter(stat => stat.mvpPlace);
  if (
    medals.length &&
    game.season !== undefined &&
    game.season < MVP_MEDALS_FROM_SEASON
  ) {
    violations.push({ rule: 'mvp-season', playerId: medals[0].playerId });
  }
  for (const place of MVP_PLACES) {
    const owners = new Set(
      medals.filter(stat => stat.mvpPlace === place).map(s => s.playerId),
    );
    if (owners.size > 1) {
      violations.push({ rule: 'mvp-place', playerId: [...owners][1] });
    }
  }

  // Fans (S10.141): each named once; that a player of the squads is no fan the server checks
  const fans = new Set<string>();
  for (const id of game.fanIds ?? []) {
    if (fans.has(id)) violations.push({ rule: 'fan-twice', fanId: id });
    fans.add(id);
  }

  if (game.status === EnumGameStatus.Published) {
    // From S26/27 somebody is MVP (S10.157), with a medal or, saved before the medals, without
    if (
      game.season !== undefined &&
      game.season >= MVP_MEDALS_FROM_SEASON &&
      !game.statistics.some(stat => stat.isMVP || stat.mvpPlace)
    ) {
      violations.push({ rule: 'mvp-missing' });
    }
    const halvesGame = {
      halfTimeAfter: game.halfTimeAfter,
      goals: game.statistics.reduce(
        (sum, s) =>
          sum +
          (s.goalsByFoot ?? 0) +
          (s.goalsByHead ?? 0) +
          (s.goalsByPenalty ?? 0) +
          (s.goalsByOwn ?? 0),
        0,
      ),
      orderedGoals: game.events?.length ?? 0,
      statistics: game.statistics,
    };
    if (game.kind === 'friendly') {
      // Only a player of both teams has halves: one for each
      violations.push(
        ...earlierHalvesViolations(halvesGame).filter(v => v.playerId),
      );
    } else if (isHalvesSeason(game.season)) {
      // From S26/27 every half is checked (P-01…P-10); P-03 is the missing position,
      // P-10 the goalkeeper of each team in each half (S10.130)
      violations.push(...halvesViolations(halvesGame));
      violations.push(
        ...goalkeeperViolations(
          game.teams.map(team => team.id),
          game.statistics,
        ),
      );
    } else {
      // Before S26/27 the half-time and the order (S10.225), and the halves of a transfer
      // player (S10.118); there are no positions (S10.127)
      violations.push(...earlierHalvesViolations(halvesGame));
    }
  }

  return violations;
}

/** A game with its goals in order, as far as the events are checked. */
export interface GameEventsToCheck {
  teams: { id: string }[];
  statistics: {
    playerId: string;
    teamId: string;
    goalsByFoot?: number;
    goalsByHead?: number;
    goalsByPenalty?: number;
    goalsByOwn?: number;
    assists?: number;
  }[];
  events?: GameEvent[];
}

export interface GameEventViolation {
  /** Dotted, as the issues of the API: `events.2.assistIds.0`, `statistics.<playerId>.assists`. */
  path: string;
  message: string;
}

const KIND_FIELD = {
  goal: 'goalsByFoot',
  head: 'goalsByHead',
  penalty: 'goalsByPenalty',
  own: 'goalsByOwn',
} as const;

/**
 * Every place where the order of the goals disagrees with the totals of the
 * players (S10.27): the goals of each kind of each scorer and the assists of each
 * player must be exactly those of the events (`goalHelpers`). A game without events has no violations.
 */
export function gameEventViolations(
  game: GameEventsToCheck,
): GameEventViolation[] {
  if (!game.events) return [];
  const out: GameEventViolation[] = [];
  const add = (path: string, message: string) => out.push({ path, message });

  const teamIds = game.teams.map(team => team.id);
  const teamsOf = new Map<string, Set<string>>();
  for (const stat of game.statistics) {
    const set = teamsOf.get(stat.playerId) ?? new Set<string>();
    set.add(stat.teamId);
    teamsOf.set(stat.playerId, set);
  }

  const seen = new Map<string, number>();
  const assists = new Map<string, number>();
  game.events.forEach((event, i) => {
    if (event.n !== i + 1) {
      add(`events.${i}.n`, 'The goals are numbered 1, 2, 3 in the order given');
    }
    if (!teamIds.includes(event.teamId)) {
      add(
        `events.${i}.teamId`,
        'The goal is credited to a team that is not in the game',
      );
    }

    const authorTeams = teamsOf.get(event.authorId);
    const rivals = teamIds.filter(id => id !== event.teamId);
    const authorOk =
      !!authorTeams &&
      (event.kind === 'own'
        ? rivals.some(id => authorTeams.has(id))
        : authorTeams.has(event.teamId));
    if (!authorOk) {
      add(
        `events.${i}.authorId`,
        event.kind === 'own'
          ? 'The author of an own goal plays for the rivals of the team of the goal'
          : 'The scorer plays for the team of the goal',
      );
    }

    // The goals of a scorer by kind: more than the totals is the extra goal
    const key = `${event.authorId}|${event.kind}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    const expected = game.statistics
      .filter(stat => stat.playerId === event.authorId)
      .reduce((sum, stat) => sum + (stat[KIND_FIELD[event.kind]] ?? 0), 0);
    if (count > expected) {
      add(
        `events.${i}.authorId`,
        'The player has no more goals of this kind in the totals',
      );
    }

    const max = event.kind === 'own' && !event.attack ? 4 : 3;
    if (event.assistIds.length > max) {
      add(
        `events.${i}.assistIds`,
        `A goal has up to ${max} ${event.kind === 'own' ? 'participants' : 'assisters'}`,
      );
    }
    const inGoal = new Set<string>();
    event.assistIds.forEach((id, j) => {
      if (id === event.authorId) {
        add(`events.${i}.assistIds.${j}`, 'A player does not assist himself');
      } else if (inGoal.has(id)) {
        add(`events.${i}.assistIds.${j}`, 'A player is named once in a goal');
      } else if (!teamsOf.get(id)?.has(event.teamId)) {
        add(
          `events.${i}.assistIds.${j}`,
          'The assister plays for the team of the goal',
        );
      }
      inGoal.add(id);
    });
    if (event.attack && !hasAttack(event.kind)) {
      add(
        `events.${i}.attack`,
        'Only a penalty and an own goal say how the attack ended',
      );
    }
    if (event.attackerId !== undefined) {
      const refuse = (message: string) =>
        add(`events.${i}.attackerId`, message);
      if (!event.attack || !hasAttack(event.kind)) {
        refuse('The player of the attack needs to know how the attack ended');
      } else if (inGoal.has(event.attackerId)) {
        refuse('A player is named once in a goal');
      } else if (
        (event.kind === 'own' && event.attackerId === event.authorId) ||
        !teamsOf.get(event.attackerId)?.has(event.teamId)
      ) {
        refuse('The player of the attack plays for the team of the goal');
      }
    }
    for (const id of goalHelpers(event)) {
      assists.set(id, (assists.get(id) ?? 0) + 1);
    }
  });

  // The totals of the players
  const totalGoals = game.statistics.reduce(
    (sum, stat) =>
      sum +
      (stat.goalsByFoot ?? 0) +
      (stat.goalsByHead ?? 0) +
      (stat.goalsByPenalty ?? 0) +
      (stat.goalsByOwn ?? 0),
    0,
  );
  if (totalGoals !== game.events.length) {
    add(
      'events',
      `The totals have ${totalGoals} goals, the order has ${game.events.length}`,
    );
  }
  for (const [playerId] of teamsOf) {
    for (const kind of GAME_EVENT_KINDS) {
      const field = KIND_FIELD[kind];
      const expected = game.statistics
        .filter(stat => stat.playerId === playerId)
        .reduce((sum, stat) => sum + (stat[field] ?? 0), 0);
      if ((seen.get(`${playerId}|${kind}`) ?? 0) < expected) {
        add(
          `statistics.${playerId}.${field}`,
          'The order of the goals has fewer goals than the totals',
        );
      }
    }
    const expectedAssists = game.statistics
      .filter(stat => stat.playerId === playerId)
      .reduce((sum, stat) => sum + (stat.assists ?? 0), 0);
    if ((assists.get(playerId) ?? 0) !== expectedAssists) {
      add(
        `statistics.${playerId}.assists`,
        'The assists of the order of the goals differ from the totals',
      );
    }
  }
  return out;
}

const gameRules = z.superRefine<
  GameToCheck & GameEventsToCheck & { number: number }
>((game, ctx) => {
  if (game.kind === 'friendly') {
    if (game.status === EnumGameStatus.Skipped) {
      ctx.addIssue({
        code: 'custom',
        message: 'A friendly game is not a week to skip',
        path: ['status'],
      });
    }
  } else if (game.number > MAX_WEEK) {
    ctx.addIssue({
      code: 'custom',
      message: `The number of a game of the league is from 1 to ${MAX_WEEK}`,
      path: ['number'],
    });
  }
  // One issue per broken rule, whatever the number of places
  for (const rule of new Set(gameRuleViolations(game).map(v => v.rule))) {
    ctx.addIssue({ code: 'custom', message: GAME_RULE_MESSAGES[rule] });
  }
  // The order of the goals: every place has its own issue with a path (S10.27)
  if (game.status !== EnumGameStatus.Skipped) {
    for (const { path, message } of gameEventViolations(game)) {
      ctx.addIssue({
        code: 'custom',
        message,
        path: path
          .split('.')
          .map(part => (/^\d+$/.test(part) ? Number(part) : part)),
      });
    }
  }
});

/** A game to create or replace (`POST /games`, `PUT /games/:id`). */
export const gameInputSchema = z.object(gameInputFields).check(gameRules);
/** A game to update (`PATCH /games/:id`): the same plus its id. */
export const gameUpdateInputSchema = z
  .object({ id: text, ...gameInputFields })
  .check(gameRules);

/**
 * The additions of a game (GLOSSARY: Дополнения матча, S10.226): they count for nothing, so they
 * change without the confirmations, in a published game too. The tags and the media have their
 * own routes. Every other field of a game is confirmed.
 */
export const GAME_ADDITIONS = [
  'kornatovskyLink',
  'kornatovskyNote',
  'description',
  'storyAuthorId',
  'staffNote',
  'fanIds',
  'look',
] as const;

/** `PATCH /games/:id/additions`: a field left out stays, any other field is refused. */
export const gameAdditionsSchema = z.strictObject({
  kornatovskyLink: z.optional(
    z.string().check(
      z.refine(value => !reviewLinkProblem(value), {
        message: `The link leads to https://${REVIEW_HOST}`,
      }),
    ),
  ),
  kornatovskyNote: z.optional(z.string().check(z.maxLength(REVIEW_NOTE_MAX))),
  description: z.optional(z.string().check(z.maxLength(STORY_MAX))),
  storyAuthorId: z.optional(z.nullable(z.uuid())),
  staffNote: z.optional(z.string().check(z.maxLength(STAFF_NOTE_MAX))),
  fanIds: z.optional(z.array(z.uuid())),
  look: z.optional(z.enum(GAME_LOOKS)),
});
export type GameAdditions = z.infer<typeof gameAdditionsSchema>;

/** The reason of a revoke of the publication (S10.35): required, it goes to the log. */
export const gameRevokeSchema = z.object({
  reason: z
    .string()
    .check(
      z.trim(),
      z.minLength(3, 'Write the reason of the revoke'),
      z.maxLength(500, 'The reason is up to 500 characters'),
    ),
});

// ---- Sign in -----------------------------------------------------------------

/**
 * Development only (S8.19): sign in as a user without Google. Without `userId`,
 * as the first administrator. The route does not exist in production.
 */
export const devSignInSchema = z.object({
  userId: z.optional(
    z
      .string()
      .check(
        z.regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
        ),
      ),
  ),
});

// ---- Connect an account to a player (S8.13, ADR 0021) ------------------------

/** The admin makes a one-day link for a player. */
export const invitationInputSchema = z.object({
  playerId: z.string().check(z.regex(/^[0-9a-f]{24}$/i)),
});
export type InvitationInput = z.infer<typeof invitationInputSchema>;

/** Shown once, at creation: the database keeps only the hash of the token. */
export const invitationSchema = z.object({
  id: z.string(),
  token: z.string(),
  url: z.string(),
  expiresAt: z.string(),
});
export type InvitationDTO = z.infer<typeof invitationSchema>;

/** What the page of the link shows: the card of the player and the time left, nothing private. */
export const invitationPreviewSchema = z.object({
  player: z.object({ displayName: z.string(), nickname: z.string() }),
  expiresAt: z.string(),
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

/** One link in the list of the admin: the status is computed, "expired" follows from `expiresAt`. */
export const INVITATION_STATUSES = [
  'active',
  'used',
  'expired',
  'revoked',
] as const;

export const invitationListItemSchema = z.object({
  id: z.string(),
  player: z.object({
    id: z.string(),
    nickname: z.string(),
    name: z.string(),
    surname: z.string(),
  }),
  status: z.enum(INVITATION_STATUSES),
  createdAt: z.string(),
  expiresAt: z.string(),
  usedAt: z.optional(z.string()),
  revokedAt: z.optional(z.string()),
});
export type InvitationListItem = z.infer<typeof invitationListItemSchema>;

/** `linkedPlayerIds`: the players who already have a Google account; nothing of the account itself. */
export const invitationListSchema = z.object({
  items: z.array(invitationListItemSchema),
  linkedPlayerIds: z.array(z.string()),
});
export type InvitationList = z.infer<typeof invitationListSchema>;

// ---- Access levels of users (admin) ------------------------------------------

/**
 * The roles an admin can give. A person with none of them has the level of a
 * guest: reads what is public (GUEST is not stored, it is the absence of a role).
 */
export const ASSIGNABLE_ROLES = [
  'ADMIN',
  'EDITOR',
  'MODERATOR',
  'USER',
] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** One role per person (ADR 0030, S10.96); `null` leaves the level of a guest. */
export const userRolesInputSchema = z.object({
  role: z.nullable(z.enum(ASSIGNABLE_ROLES)),
});
export type UserRolesInput = z.infer<typeof userRolesInputSchema>;

/** Why an admin blocks an account (S8.21): kept with the account, shown to admins. */
export const userBlockInputSchema = z.object({
  reason: z
    .string()
    .check(z.trim(), z.minLength(3, 'Give a reason'), z.maxLength(500)),
});
export type UserBlockInput = z.infer<typeof userBlockInputSchema>;

/** The states of an account (S8.32, GLOSSARY: Состояние учётной записи). */
export const ACCOUNT_STATES = [
  'active',
  'blocked',
  'archived',
  'deceased',
] as const;

/** What an admin sets instead of deleting (S8.32); a block has its own route and a reason. */
export const accountStateInputSchema = z.object({
  state: z.enum(['active', 'archived', 'deceased']),
});
export type AccountStateInput = z.infer<typeof accountStateInputSchema>;

// ---- Own profile (S10.90, ADR 0027) ------------------------------------------

/** What a person changes about himself: the own fields. Accounts of services are not here. */
export const profileInputSchema = z.object({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, 'Name is required'), z.maxLength(60)),
  surname: z.string().check(z.trim(), z.maxLength(60)),
  /** Unique among users, case ignored; `null` removes it. */
  nickname: z.nullable(
    z
      .string()
      .check(
        z.trim(),
        z.minLength(2, 'At least 2 characters'),
        z.maxLength(30),
      ),
  ),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

/** The own surname on the site (S10.168): `PUT /me/surname`, `hidden` leaves its first letter. */
export const surnameInputSchema = z.object({ hidden: z.boolean() });
export type SurnameInput = z.infer<typeof surnameInputSchema>;

/** The own nickname on the site (S10.218): `PUT /me/nickname`. */
export const nicknameInputSchema = z.object({ hidden: z.boolean() });
export type NicknameInput = z.infer<typeof nicknameInputSchema>;

// ---- Birthdays (S10.180) -----------------------------------------------------------

/** Who is told the birthday: nobody, or everybody the day and the month, or with the age. */
export const BIRTHDAY_VISIBILITIES = ['hidden', 'day', 'age'] as const;
export type BirthdayVisibility = (typeof BIRTHDAY_VISIBILITIES)[number];

/** The own birthday, for the person alone: `PUT /me/birthday`. */
export const birthdayInputSchema = z.object({
  /** `1991-03-02`; `null` removes the date, and the choice with it. */
  birthDate: z.nullable(
    z.iso
      .date()
      .check(
        z.refine(
          day => day >= '1900-01-01' && Date.parse(day) <= Date.now(),
          'A birth date between 1900 and today',
        ),
      ),
  ),
  visibility: z.enum(BIRTHDAY_VISIBILITIES),
});
export type BirthdayInput = z.infer<typeof birthdayInputSchema>;

/** The own birthday as stored; `hidden` until the person chooses. */
export const birthdaySchema = z.object({
  birthDate: z.nullable(z.string()),
  visibility: z.enum(BIRTHDAY_VISIBILITIES),
});
export type Birthday = z.infer<typeof birthdaySchema>;

/**
 * A birthday the site tells about, for everybody but who hides it: from today to the end
 * of the third month after this one (S10.235). No year of birth; `turns` only of who shows the age.
 */
export const shownBirthdaySchema = z.object({
  playerId: z.string(),
  /** The day of the coming birthday, `2026-12-28`. */
  on: z.string(),
  inDays: z.int(),
  turns: z.optional(z.int()),
});
export const shownBirthdaysSchema = z.array(shownBirthdaySchema);
export type ShownBirthdayDTO = z.infer<typeof shownBirthdaySchema>;

// ---- Own preferences (S10.169) ------------------------------------------------

/** The season the pages open with: of today, the one opened last, the whole career. */
export const PREFERRED_SEASONS = ['current', 'last', 'career'] as const;
export type PreferredSeason = (typeof PREFERRED_SEASONS)[number];

const preferenceFields = {
  season: z.enum(PREFERRED_SEASONS),
  view: z.enum(['table', 'cards']),
  values: z.enum(['total', 'game']),
  system: z.enum(['Ancient', 'Positional']),
  /** `auto`: as the device has it (S10.50). */
  theme: z.enum(['light', 'dark', 'auto']),
  /** The language of the site; not chosen: the one of the browser (S10.203). */
  language: z.enum(['en', 'lv', 'ru']),
  /** The season opened last, by its end year: what `season: 'last'` means. */
  lastSeason: z.int().check(z.gte(2011), z.lte(2100)),
};

/** How the pages open for the person. A field that is not there: as the site does. */
export const preferencesSchema = z.object({
  season: z.optional(preferenceFields.season),
  view: z.optional(preferenceFields.view),
  values: z.optional(preferenceFields.values),
  system: z.optional(preferenceFields.system),
  theme: z.optional(preferenceFields.theme),
  language: z.optional(preferenceFields.language),
  lastSeason: z.optional(preferenceFields.lastSeason),
});
export type Preferences = z.infer<typeof preferencesSchema>;

/** A change of some preferences; `null` gives the choice back to the site. */
export const preferencesInputSchema = z.strictObject({
  season: z.optional(z.nullable(preferenceFields.season)),
  view: z.optional(z.nullable(preferenceFields.view)),
  values: z.optional(z.nullable(preferenceFields.values)),
  system: z.optional(z.nullable(preferenceFields.system)),
  theme: z.optional(z.nullable(preferenceFields.theme)),
  language: z.optional(z.nullable(preferenceFields.language)),
  lastSeason: z.optional(z.nullable(preferenceFields.lastSeason)),
});
export type PreferencesInput = z.infer<typeof preferencesInputSchema>;

// ---- Open registration (S8.20, ADR 0027) ------------------------------------------

/**
 * The form of a new person after Google: name and surname, both required, and
 * the consent to the privacy policy. No nickname: the person sets it later in
 * the profile (S10.95).
 */
export const registrationInputSchema = z.object({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, 'Name is required'), z.maxLength(60)),
  surname: z
    .string()
    .check(z.trim(), z.minLength(1, 'Surname is required'), z.maxLength(60)),
  consent: z.literal(true, 'Agree to the privacy policy to continue'),
});
export type RegistrationInput = z.infer<typeof registrationInputSchema>;

/** Is registration open, and the registration of this browser, if one waits. */
export const registrationStatusSchema = z.object({
  open: z.boolean(),
  pending: z.nullable(
    z.object({
      email: z.string(),
      picture: z.optional(z.string()),
      /** What Google says: offered with a button, never filled in silently. */
      suggested: z.object({
        name: z.optional(z.string()),
        surname: z.optional(z.string()),
      }),
    }),
  ),
});
export type RegistrationStatus = z.infer<typeof registrationStatusSchema>;

/** The own account: own fields to edit, what the services said (read-only), the linked player. */
export const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  /** The site shows only the first letter of the surname (S10.168). */
  surnameHidden: z.boolean(),
  nickname: z.nullable(z.string()),
  /** The site does not show the nickname (S10.218). */
  nicknameHidden: z.boolean(),
  email: z.nullable(z.string()),
  roles: z.array(z.string()),
  /** The own photo: `avatars/<key>`, or an address (S15.4). */
  avatar: z.nullable(z.string()),
  /** The published games the person came to as a fan (S10.141); a count, not a role. */
  fanGames: z.int(),
  identities: z.array(
    z.object({
      provider: z.string(),
      email: z.nullable(z.string()),
      name: z.nullable(z.string()),
      picture: z.nullable(z.string()),
      linkedAt: z.nullable(z.string()),
      lastSignInAt: z.nullable(z.string()),
    }),
  ),
  player: z.nullable(
    z.object({
      id: z.string(),
      displayName: z.string(),
      number: z.nullable(z.number()),
    }),
  ),
});
export type Profile = z.infer<typeof profileSchema>;

/** A row of the list of accounts for the staff (S10.96): never the Google id. */
export const adminUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  nickname: z.optional(z.string()),
  /** What the person hid on the site (S10.168, S10.218). */
  surnameHidden: z.boolean(),
  nicknameHidden: z.boolean(),
  /** The Google address the person signs in under. */
  email: z.nullable(z.string()),
  /** The photo Google gave at the last sign-in. */
  picture: z.nullable(z.string()),
  /** `null`: has not signed in yet. */
  lastSignInAt: z.nullable(z.string()),
  roles: z.array(z.string()),
  hasGoogle: z.boolean(),
  /** Set while the account is blocked (S8.21): when and why. */
  blocked: z.nullable(z.object({ at: z.string(), reason: z.string() })),
  /** The state in force (S8.32); a block stays under "archived" and "deceased". */
  state: z.enum(ACCOUNT_STATES),
  /** Since when the account is archived or its person is marked as deceased. */
  stateAt: z.nullable(z.string()),
});
export type AdminUser = z.infer<typeof adminUserSchema>;
export const adminUsersSchema = z.array(adminUserSchema);

/** The Google address an admin sets: the person signs in with Google under it (S8.19). */
const googleEmail = z.pipe(
  z.string().check(
    z.trim(),
    z.toLowerCase(),
    // The longest address of a mailbox (RFC 5321, erratum 1690)
    z.maxLength(254, 'Up to 254 characters'),
  ),
  z.email('Enter a valid email'),
);

/** An admin invites a person by the Google address, a player is not needed (S10.93). */
export const userInviteInputSchema = z.object({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, 'Name is required'), z.maxLength(60)),
  surname: z.string().check(z.trim(), z.maxLength(60)),
  email: googleEmail,
  role: z.enum(ASSIGNABLE_ROLES),
});
export type UserInviteInput = z.infer<typeof userInviteInputSchema>;

/** An admin changes the own fields of a person and the address; `null` takes the address away (S10.93). */
export const adminUserUpdateInputSchema = z.extend(profileInputSchema, {
  /** At the request of the person (S10.168, S10.218); left out, it stays as it is. */
  surnameHidden: z.optional(z.boolean()),
  nicknameHidden: z.optional(z.boolean()),
  email: z.nullable(googleEmail),
});
export type AdminUserUpdateInput = z.infer<typeof adminUserUpdateInputSchema>;

/** A person without access asks for it from the sign-in page (S8.26): the admin decides. */
export const accessRequestInputSchema = z.object({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, 'Name is required'), z.maxLength(60)),
  surname: z
    .string()
    .check(z.trim(), z.minLength(1, 'Surname is required'), z.maxLength(60)),
  nickname: z.optional(z.nullable(z.string().check(z.trim(), z.maxLength(30)))),
  email: googleEmail,
});
export type AccessRequestInput = z.infer<typeof accessRequestInputSchema>;

/** A request in the queue of the admin. */
export const accessRequestSchema = z.object({
  id: z.string(),
  name: z.string(),
  surname: z.string(),
  nickname: z.nullable(z.string()),
  email: z.string(),
  createdAt: z.string(),
});
export type AccessRequest = z.infer<typeof accessRequestSchema>;
export const accessRequestsSchema = z.array(accessRequestSchema);

// ---- "This is me": a person claims a player (S10.91, ADR 0027) ------------------

export const PLAYER_CLAIM_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
] as const;

export const playerClaimInputSchema = z.object({
  playerId: objectIdText,
  message: z.optional(
    z
      .string()
      .check(z.trim(), z.maxLength(500, 'The message is up to 500 characters')),
  ),
});
export type PlayerClaimInput = z.infer<typeof playerClaimInputSchema>;

export const playerClaimRejectSchema = z.object({
  reason: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Say why'),
      z.maxLength(500, 'The reason is up to 500 characters'),
    ),
});
export type PlayerClaimReject = z.infer<typeof playerClaimRejectSchema>;

/** The staff links a person to a player without a claim: the same merge. */
export const linkPlayerInputSchema = z.object({ playerId: objectIdText });
export type LinkPlayerInput = z.infer<typeof linkPlayerInputSchema>;

/**
 * A claim as the server sends it. `claimant` only goes to the staff: the
 * person, the Google data; the person sees the own claim without it.
 */
export const playerClaimSchema = z.object({
  id: z.string(),
  status: z.enum(PLAYER_CLAIM_STATUSES),
  message: z.nullable(z.string()),
  reason: z.nullable(z.string()),
  createdAt: z.string(),
  decidedAt: z.nullable(z.string()),
  player: z.object({
    id: z.string(),
    /** The name to show (S10.95). */
    displayName: z.string(),
    /** Of the person behind the player; empty: none. */
    nickname: z.string(),
    number: z.nullable(z.number()),
    name: z.nullable(z.string()),
    surname: z.nullable(z.string()),
  }),
  claimant: z.optional(
    z.object({
      id: z.string(),
      name: z.string(),
      surname: z.string(),
      nickname: z.nullable(z.string()),
      email: z.nullable(z.string()),
      google: z.nullable(
        z.object({
          name: z.nullable(z.string()),
          email: z.nullable(z.string()),
          picture: z.nullable(z.string()),
        }),
      ),
    }),
  ),
});
export type PlayerClaim = z.infer<typeof playerClaimSchema>;
export const playerClaimsSchema = z.array(playerClaimSchema);
/** The latest own claim, or null when the person has none. */
export const myPlayerClaimSchema = z.nullable(playerClaimSchema);

/** The answer of an approve: the user who stays, the player's own. */
export const playerClaimDecisionSchema = z.looseObject({
  ...playerClaimSchema.shape,
  userId: z.optional(z.string()),
});

/** The admin lets the person in with a role: the account is made as by an invite. */
export const accessRequestApproveInputSchema = z.object({
  role: z.enum(ASSIGNABLE_ROLES),
});
export type AccessRequestApproveInput = z.infer<
  typeof accessRequestApproveInputSchema
>;

// ---- The closing of a season (S10.140) ------------------------------------------

/** The tasks of the closing, in their order; the rules are in `@sfl/domain` (`season-close.ts`). */
export const SEASON_CLOSE_TASK_KEYS = [
  'games',
  'tournament',
  'statistics',
  'next-season',
  'forecast',
] as const;
export type SeasonCloseTaskKey = (typeof SEASON_CLOSE_TASK_KEYS)[number];

export const UNFINISHED_PROBLEMS = [
  'missing',
  'not-published',
  'captains',
  'score',
  'squads',
] as const;
export type UnfinishedProblem = (typeof UNFINISHED_PROBLEMS)[number];

/** Why a task is not needed, or why a closed season is opened again. */
export const seasonCloseReasonSchema = z.object({
  reason: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, 'Say why'),
      z.maxLength(500, 'The reason is up to 500 characters'),
    ),
});
export type SeasonCloseReason = z.infer<typeof seasonCloseReasonSchema>;

/** For the whole staff: the season to work in and the one that waits to be closed. */
export const seasonClosingOverviewSchema = z.object({
  working: z.number(),
  pending: z.nullable(z.number()),
});
export type SeasonClosingOverview = z.infer<typeof seasonClosingOverviewSchema>;

/** The closing of one season: the tasks with their state, the kept results, the journal. */
export const seasonClosingSchema = z.object({
  season: z.number(),
  /** `null`: the season goes on, nothing can be done yet. */
  ended: z.nullable(z.enum(['last-game', 'calendar'])),
  closed: z.nullable(z.object({ at: z.string(), by: z.string() })),
  tasks: z.array(
    z.object({
      key: z.enum(SEASON_CLOSE_TASK_KEYS),
      title: z.string(),
      text: z.string(),
      state: z.enum(['open', 'done', 'skipped']),
      /** Done once, but the data has changed since. */
      stale: z.boolean(),
      by: z.nullable(z.string()),
      at: z.nullable(z.string()),
      reason: z.nullable(z.string()),
    }),
  ),
  unfinished: z.array(
    z.object({ number: z.number(), problem: z.enum(UNFINISHED_PROBLEMS) }),
  ),
  tournament: z.nullable(
    z.object({
      entrants: z.array(z.string()),
      champion: z.nullable(z.string()),
      standings: z.array(
        z.object({
          id: z.string(),
          games: z.number(),
          w: z.number(),
          d: z.number(),
          l: z.number(),
          rate: z.number(),
          few: z.boolean(),
        }),
      ),
    }),
  ),
  statistics: z.nullable(
    z.object({
      players: z.array(
        z.object({
          playerId: z.string(),
          games: z.number(),
          goals: z.number(),
          ancient: z.number(),
          positional: z.nullable(z.number()),
          mvp: z.number(),
        }),
      ),
      leaders: z.object({
        ancient: z.array(z.string()),
        positional: z.array(z.string()),
      }),
      mvp: z.array(z.string()),
    }),
  ),
  log: z.array(
    z.object({
      action: z.enum(['closed', 'reopened']),
      by: z.string(),
      at: z.string(),
      reason: z.nullable(z.string()),
    }),
  ),
});
export type SeasonClosing = z.infer<typeof seasonClosingSchema>;

// ---- Permissions of the roles (S8.28, ADR 0030) -------------------------------

/** The roles an action can be opened to: the ladder, highest first. */
export const PERMISSION_ROLES = [
  'ADMIN',
  'EDITOR',
  'MODERATOR',
  'USER',
] as const;
export type PermissionRole = (typeof PERMISSION_ROLES)[number];

/** The areas of the page of permissions, in the order shown (S10.105). */
export const PERMISSION_AREAS = [
  'Games',
  'Players',
  'Accounts and access',
  'Content',
  'System',
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number];

/**
 * Every action whose threshold the owner may move: one row of the defaults of
 * docs/access-matrix.md. `min` is the default threshold, `fixed` keeps it at ADMIN
 * (the page of permissions, roles, migrations: nobody locks the admin out).
 */
export const PERMISSIONS = {
  'games.confirm': {
    label:
      'Confirm games, take the own confirmation back, revoke a publication; see drafts in the games and in Statistics',
    area: 'Games',
    min: 'MODERATOR',
  },
  'comments.moderate': {
    label: 'Comments: the queue, review, delete',
    area: 'Content',
    min: 'MODERATOR',
  },
  'media.manage': {
    label: 'Photos and videos',
    area: 'Content',
    min: 'MODERATOR',
  },
  'tags.manage': {
    label: 'Tags: put them on games, players and photos, rename, merge, delete',
    area: 'Content',
    min: 'MODERATOR',
  },
  'tournament.entrants': {
    label: 'Captains tournament: who plays it in a season',
    area: 'Players',
    min: 'MODERATOR',
  },
  'users.roles': {
    label: 'Accounts: see them, give a role below the own, block',
    area: 'Accounts and access',
    min: 'MODERATOR',
  },
  'games.edit': {
    label: 'Wizard: create and edit games, the lease',
    area: 'Games',
    min: 'EDITOR',
  },
  // The key stays: the threshold the owner set is stored under it. Nothing deletes a game (S10.156)
  'games.delete': {
    label: 'Games deleted before: see and restore them',
    area: 'Games',
    min: 'EDITOR',
  },
  'games.missing': {
    label: 'Missing games, Process games, the schedule',
    area: 'Games',
    min: 'EDITOR',
  },
  'players.edit': {
    label: 'Players: create and edit, invitation links',
    area: 'Players',
    min: 'EDITOR',
  },
  'users.edit': {
    label: 'Accounts: the card and the Google address',
    area: 'Accounts and access',
    min: 'EDITOR',
  },
  'access-requests.answer': {
    label: 'Requests for access: let in, turn down',
    area: 'Accounts and access',
    min: 'EDITOR',
  },
  'teams.edit': { label: 'Teams', area: 'Games', min: 'EDITOR' },
  'claims.answer': {
    label: '"This is me" claims: link a person to a player',
    area: 'Players',
    min: 'EDITOR',
  },
  'players.delete': {
    label: 'Archive and anonymize players, recalculate statistics',
    area: 'Players',
    min: 'ADMIN',
  },
  'season.close': {
    label: 'Close a season, open a closed one again',
    area: 'Games',
    min: 'ADMIN',
  },
  'users.unlink': {
    label: 'Unlink a Google account',
    area: 'Accounts and access',
    min: 'ADMIN',
  },
  // Fixed: nobody but an admin takes the ribbon off (S8.32)
  'users.state': {
    label: 'Accounts: the archive and the mark "passed away"',
    area: 'Accounts and access',
    min: 'ADMIN',
    fixed: true,
  },
  'audit.read': { label: 'The log of actions', area: 'System', min: 'ADMIN' },
  'server.read': {
    label: 'The server: disk, memory, processor',
    area: 'System',
    min: 'ADMIN',
  },
  'visits.read': {
    label: 'Visit statistics: which sections are opened and for how long',
    area: 'System',
    min: 'ADMIN',
  },
  'backups.manage': {
    label: 'Dumps of the database: make, check, download',
    area: 'System',
    min: 'ADMIN',
  },
  'permissions.manage': {
    label: 'Roles and permissions',
    area: 'System',
    min: 'ADMIN',
    fixed: true,
  },
  'roles.manage': {
    label: 'Roles in the database',
    area: 'System',
    min: 'ADMIN',
    fixed: true,
  },
  'migrations.run': {
    label: 'Migrations',
    area: 'System',
    min: 'ADMIN',
    fixed: true,
  },
} as const satisfies Record<
  string,
  { label: string; area: PermissionArea; min: PermissionRole; fixed?: true }
>;
export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

/** One action with the threshold in force, for the page of permissions. */
export const permissionSchema = z.object({
  key: z.string(),
  label: z.string(),
  min: z.enum(PERMISSION_ROLES),
  default: z.enum(PERMISSION_ROLES),
  fixed: z.boolean(),
});
export type Permission = z.infer<typeof permissionSchema>;
export const permissionsSchema = z.array(permissionSchema);

export const permissionInputSchema = z.object({
  min: z.enum(PERMISSION_ROLES),
});
export type PermissionInput = z.infer<typeof permissionInputSchema>;

/** The actions open to the signed-in person. */
export const myPermissionsSchema = z.object({ keys: z.array(z.string()) });
export type MyPermissions = z.infer<typeof myPermissionsSchema>;

// ---- Feature flags by role (S8.29, ADR 0038) ----------------------------------

/** Who sees a feature that is on, from the admin down the ladder of roles to every visitor. */
export const FEATURE_AUDIENCES = [
  'ADMIN',
  'EDITOR',
  'MODERATOR',
  'USER',
  'EVERYONE',
] as const;
export type FeatureAudience = (typeof FEATURE_AUDIENCES)[number];

/** The flag of the page that turns the flags: hidden, it could not be brought back. */
export const FIXED_FEATURES: readonly string[] = ['FF_ADMIN_PAGE_FEATURES'];

/** `FF_ADMIN_<NAME>` or `FF_PUBLIC_<NAME>` (S10.217); the server also asks for a flag of the catalog. */
export const featureFlagSchema = z
  .string()
  .check(z.maxLength(64), z.regex(/^FF_[A-Z0-9]+(_[A-Z0-9]+)*$/));

/**
 * Every flag of the server for the person who asks: on and off. A flag that is in
 * neither list (a client newer than the server) stays as the build has it.
 */
export const featuresSchema = z.object({
  on: z.array(z.string()),
  off: z.array(z.string()),
});
export type Features = z.infer<typeof featuresSchema>;

/** One flag as the admin sees it: the switch, who sees it when it is on, and since when it is so. */
export const featureAudienceSchema = z.object({
  key: z.string(),
  enabled: z.boolean(),
  audience: z.enum(FEATURE_AUDIENCES),
  changedAt: z.nullable(z.string()),
});
export type FeatureAudienceRow = z.infer<typeof featureAudienceSchema>;
export const featureAudiencesSchema = z.array(featureAudienceSchema);

/** The switch, the audience or both; what is not sent stays as it is. */
export const featureAudienceInputSchema = z
  .object({
    enabled: z.optional(z.boolean()),
    audience: z.optional(z.enum(FEATURE_AUDIENCES)),
  })
  .check(
    z.refine(
      ({ enabled, audience }) =>
        enabled !== undefined || audience !== undefined,
      'Send enabled or audience',
    ),
  );
export type FeatureAudienceInput = z.infer<typeof featureAudienceInputSchema>;
