import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ObjectId } from 'src/constants';
import type {
  IGameMetadata,
  IPlayerGameResultMetadata,
  VersionContent,
  VersionVote,
} from '@sfl/domain';
import {
  EnumGameStatus,
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  GAME_KINDS,
  GAME_LOOKS,
  GAME_TODO_KINDS,
  type GameKind,
  type GameLook,
  type GameTodoKind,
  type GameEvent,
  type HalfPosition,
  type PlayerStatisticDTO,
} from '@sfl/schemas';
import { Types } from 'mongoose';
import { ITeam, Team } from '../teams/team.schema';

// The API shape (@sfl/schemas). Games stored before own goals were counted
// have no `goalsByOwn`, so in the database it is optional.
export type IPlayerStatistic = Omit<PlayerStatisticDTO, 'goalsByOwn'> & {
  goalsByOwn?: number;
};

export { EnumGameStatus };

export type { IGameMetadata, IPlayerGameResultMetadata };

export interface IGame {
  id: string;
  /** Friendly or of the league (S10.227); none in a game saved before the kinds: of the league. */
  kind?: GameKind;
  number: number;
  season: number;
  playedAt: Date;
  status: EnumGameStatus;
  teams: [ITeam, ITeam];
  statistics: PlayerStatistic[];
  /** The round review on sport.kornatovsky.lv (S10.98). */
  kornatovskyLink: string;
  kornatovskyNote: string;
  /** The story of the game (S10.39). */
  description: string;
  /** The account that wrote the story (S10.132); its name is made for each answer. */
  storyAuthorId?: string | null;
  /** The note of the staff (S10.103): not published. */
  staffNote?: string;
  look?: GameLook;
  /** Why there was no game (S10.32): only in a skipped week. */
  skipReason?: string;
  /** The fans (S10.141): the accounts of the people; they count for nothing. */
  fanIds?: string[];
  /** The invited players (S10.229): the id in the rows and the account. */
  invited?: { id: string; userId: string }[];
  /** The tags (S14.2): their own route changes them. */
  tagIds?: unknown[];
  metadata: IGameMetadata;
  /** The goals in the order they were scored (S10.27). */
  events?: GameEvent[];
  /** The half-time divider (S10.104): goals of the order before the break. */
  halfTimeAfter?: number | null;
  /** The final score written down for the check of the table (S10.85): not published. */
  finalScore?: (number | null)[] | null;
  /** Who confirmed the draft (S10.35). */
  confirmations?: { accountId: string; name?: string; at: Date }[];
  /** Who saved the game (S10.35): they alone do not publish it. */
  editors?: string[];
  /** Who created the game: set once, a later save does not change it. */
  createdBy?: string;
  /** The checker whose change made a draft of a game on review (S10.158). */
  returnedBy?: string | null;
  revoked?: { reason: string; accountId: string; at: Date };
  /** The to-do list (S10.99): open items stop the confirmation. */
  todos?: GameTodoRecord[];
  /** The versions and the last votes (S10.158): `select: false`. */
  history?: GameVersionRecord[];
  historyVotes?: VersionVote[];
  version?: number;
  deletedAt?: Date | null;
  lock?: {
    accountId: string;
    name: string;
    acquiredAt: Date;
    expiresAt: Date;
  } | null;
}

/** An item of the to-do list of a game (GLOSSARY: Чек-лист игры, S10.99). */
export interface GameTodoRecord {
  id: string;
  kind: GameTodoKind;
  text: string;
  step?: number;
  place: string;
  /** What it is about, narrower than the step (S10.100). */
  playerId?: string;
  goal?: number;
  createdBy: string;
  createdByName: string;
  createdAt: Date;
  doneBy: string | null;
  doneByName: string | null;
  doneAt: Date | null;
  doneReason?: string | null;
  replies: GameTodoReplyRecord[];
}

/** A reply under an item of the list (S10.157). */
export interface GameTodoReplyRecord {
  id: string;
  text: string;
  createdBy: string;
  createdByName: string;
  createdAt: Date;
}

/** A version of the game in its history (S10.158); `@sfl/domain` makes it. */
export interface GameVersionRecord {
  n: number;
  by: string | null;
  startedAt: Date;
  at: Date;
  closed?: boolean;
  content: VersionContent;
}

@Schema({
  _id: false,
})
export class PlayerStatistic implements IPlayerStatistic {
  @ApiProperty({ type: String })
  @Prop({ type: ObjectId, ref: 'Player', required: true })
  playerId: string;

  @ApiProperty({ type: String })
  @Prop({
    type: ObjectId,
    ref: Team.name,
    required: true,
  })
  teamId: string;

  @ApiProperty()
  @Prop({ type: Number, required: true, default: 0 })
  goalsByFoot: number;

  @ApiProperty()
  @Prop({ type: Number, required: true, default: 0 })
  goalsByHead: number;

  @ApiProperty()
  @Prop({ type: Number, required: true, default: 0 })
  goalsByPenalty: number;

  @ApiProperty()
  @Prop({ type: Number, required: false, default: 0 })
  goalsByOwn?: number;

  @ApiProperty()
  @Prop({ type: Number, required: true, default: 0 })
  assists: number;

  @ApiProperty({ type: Boolean, required: true, default: false })
  @Prop({ type: Boolean })
  isMVP: boolean;

  /** The medal of an MVP from the season S26/27 (S10.101): 1 gold, 2 silver, 3 bronze. */
  @ApiProperty({
    type: Number,
    required: false,
    nullable: true,
    enum: [1, 2, 3],
  })
  @Prop({ type: Number, default: null })
  mvpPlace?: 1 | 2 | 3 | null;

  @ApiProperty({ type: Boolean, required: true, default: false })
  @Prop({ type: Boolean })
  isDual: boolean;

  @ApiProperty({ type: Boolean, default: false })
  @Prop({ type: Boolean })
  isCaptain: boolean;

  @ApiProperty({
    type: String,
    default: null,
    enum: EnumPlayerPosition,
  })
  @Prop({ type: String, default: null, isEnum: true })
  position: EnumPlayerPosition | null;

  @ApiProperty({
    type: String,
    default: null,
    enum: EnumPlayerPositionDetail,
  })
  @Prop({ type: String, default: null, isEnum: true })
  positionDetail: EnumPlayerPositionDetail | null;

  /**
   * The 1st and the 2nd half (ADR 0031): the position in each, `null` when not played for
   * this team. `position` / `positionDetail` above are the starting position, derived.
   */
  @ApiProperty({ type: Object, isArray: true, required: false })
  @Prop({ type: [Object], default: undefined })
  halves?: (HalfPosition | null)[];

  /** The half of the injury (S10.104): 1, 2 or none. */
  @ApiProperty({ type: Number, required: false, nullable: true, enum: [1, 2] })
  @Prop({ type: Number, default: null })
  injuredInHalf?: 1 | 2 | null;
}

export const PlayerStatisticSchema =
  SchemaFactory.createForClass(PlayerStatistic);

@Schema({
  id: true,
  timestamps: true,
  versionKey: '_gen',
  toObject: {
    transform: (_doc, ret: Record<string, any>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
  toJSON: {
    transform: (_doc, ret: Record<string, any>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
})
export class Game implements IGame {
  @ApiProperty()
  id: string;

  /** Friendly or of the league (S10.227): set once, a later save does not change it. */
  @ApiProperty({ type: String, enum: GAME_KINDS, required: false })
  @Prop({ type: String, enum: GAME_KINDS, required: false })
  kind?: GameKind;

  /** The dress of the card and the page (S10.230), an addition; none is plain. */
  @ApiProperty({ type: String, enum: GAME_LOOKS, required: false })
  @Prop({ type: String, enum: GAME_LOOKS, required: false })
  look?: GameLook;

  /** The week of the season; of a friendly game its day, `20261231`. */
  @ApiProperty({ default: 1 })
  @Prop({ type: Number, required: true })
  number: number;

  @ApiProperty({ default: 2010 })
  @Prop({ type: Number, required: true, index: true })
  season: number;

  @ApiProperty()
  @Prop({ type: Date, required: true })
  playedAt: Date;

  @ApiProperty({ type: String, enum: EnumGameStatus })
  @Prop({
    type: String,
    enum: EnumGameStatus,
    required: true,
  })
  status: EnumGameStatus;

  @ApiProperty({ type: Object, isArray: true })
  @Prop({
    type: Object,
    required: true,
  })
  teams: [ITeam, ITeam];

  @ApiProperty({ type: [PlayerStatistic] })
  @Prop({
    type: [PlayerStatisticSchema],
  })
  statistics: PlayerStatistic[];

  /** The round review on sport.kornatovsky.lv (GLOSSARY: Обзор тура, S10.98). */
  @ApiProperty({ type: String })
  @Prop({ type: String, default: '' })
  kornatovskyLink: string;

  /** The whole text of the review. */
  @ApiProperty({ type: String })
  @Prop({ type: String, default: '' })
  kornatovskyNote: string;

  /** The story of the game: emotions, a text commentary (S10.39). */
  @ApiProperty({ type: String })
  @Prop({ type: String, default: '' })
  description: string;

  /**
   * The account that wrote the story (S10.132): a user id, like `createdBy`. The name is not
   * stored: the answer makes it from the profile, so a renamed person is shown by the new name.
   */
  @ApiProperty({ type: String, required: false, nullable: true })
  @Prop({ type: String, default: null })
  storyAuthorId: string | null;

  /** The note of the staff while the game is filled (S10.103): never published. */
  @ApiProperty({ type: String, required: false })
  @Prop({ type: String, default: '' })
  staffNote: string;

  /** Why there was no game that week (S10.32): public, only in a skipped week. */
  @ApiProperty({ type: String, required: false })
  @Prop({ type: String, default: '' })
  skipReason: string;

  /**
   * The fans of the game (S10.141): the ids of their accounts, like `editors`. The names are not
   * stored: the answer makes them, so a renamed person is shown by the new name.
   */
  @Prop({ type: [String], default: undefined })
  fanIds?: string[];

  /**
   * The invited players of a friendly game (S10.229): people without a player of the league. The id
   * is the one in `statistics`; the names are made for the answer, as those of the fans.
   */
  @Prop({
    type: [{ _id: false, id: String, userId: String }],
    default: undefined,
  })
  invited?: { id: string; userId: string }[];

  /** The tags of the game (S14.2, ADR 0033): changed only by `PUT /games/:id/tags`. */
  @Prop({ type: [ObjectId], default: undefined })
  tagIds?: Types.ObjectId[];

  @Prop({ type: Object, required: false, default: {} })
  metadata: IGameMetadata;

  /** The goals in the order they were scored; absent when the order is not known (S10.27). */
  @Prop({ type: [Object], required: false, default: undefined })
  events?: GameEvent[];

  /** The half-time divider (S10.104): goals of the order before the break; null when unknown. */
  @Prop({ type: Number, required: false, default: null })
  halfTimeAfter?: number | null;

  /**
   * The final score written down for the check of the table (S10.85), in the order of `teams`;
   * the score of the game is always counted from the statistics. Never published.
   */
  @Prop({ type: [Number], required: false, default: undefined })
  finalScore?: (number | null)[] | null;

  /**
   * Who confirmed the draft (S10.35): two different people publish it. Any change
   * of the content clears them. `accountId` is the id of the user.
   */
  @Prop({
    type: [{ _id: false, accountId: String, name: String, at: Date }],
    default: [],
  })
  confirmations: { accountId: string; name?: string; at: Date }[];

  /**
   * The accounts that saved the game: one of them may confirm it, but a second
   * confirmation of someone who did not fill it is needed (S10.35). Edits add to it.
   */
  @Prop({ type: [String], default: [] })
  editors: string[];

  /** The account that created the game; a game saved before the field gets the first of its editors. */
  @Prop({ type: String, required: false })
  createdBy?: string;

  /**
   * The checker whose change made a draft of a game on review, while it is the last change
   * (S10.158): he may send it back to the creator with his vote.
   */
  @Prop({ type: String, default: null })
  returnedBy?: string | null;

  /**
   * The versions of the game (S10.158), at most `HISTORY_LIMIT`: heavy, so never read with the
   * game, only by `GET /games/:id/history` and by a save. An aggregation leaves it out itself.
   */
  @Prop({
    type: [
      {
        _id: false,
        n: Number,
        by: String,
        startedAt: Date,
        at: Date,
        closed: Boolean,
        content: Object,
      },
    ],
    select: false,
    default: undefined,
  })
  history?: GameVersionRecord[];

  /** The version each person voted for last (S10.158): his changes are counted from it. */
  @Prop({
    type: [{ _id: false, accountId: String, n: Number }],
    select: false,
    default: undefined,
  })
  historyVotes?: VersionVote[];

  /**
   * The to-do list of the game (S10.99): questions and comments of who fills and checks it.
   * Changed only by its own routes; a save of the game keeps it and does not raise the version.
   */
  @Prop({
    type: [
      {
        _id: false,
        id: String,
        kind: { type: String, enum: GAME_TODO_KINDS, default: 'question' },
        text: String,
        step: Number,
        place: String,
        playerId: String,
        goal: Number,
        createdBy: String,
        createdByName: String,
        createdAt: Date,
        doneBy: String,
        doneByName: String,
        doneAt: Date,
        doneReason: String,
        replies: {
          type: [
            {
              _id: false,
              id: String,
              text: String,
              createdBy: String,
              createdByName: String,
              createdAt: Date,
            },
          ],
          default: [],
        },
      },
    ],
    default: [],
  })
  todos: GameTodoRecord[];

  /** Grows with every change of the game: a save of an old version is refused (S10.54). */
  @Prop({ type: Number, default: 1 })
  version: number;

  /** The lease of the game: only its holder saves it (S10.54, ADR 0015). */
  @Prop({ type: Object, required: false, default: null })
  lock?: {
    accountId: string;
    name: string;
    acquiredAt: Date;
    expiresAt: Date;
  } | null;

  /** When the game was deleted (S10.2); absent for a living game. Deleted games are hidden. */
  @Prop({ type: Date, required: false })
  deletedAt?: Date | null;

  /** The last revoke of the publication: why, who, when. */
  @Prop({ type: Object, required: false })
  revoked?: { reason: string; accountId: string; at: Date };

  [key: string]: any;
}

// If you want to create a DTO for updating the game, you can use PartialType
export class UpdateGame extends PartialType(Game) {}

export const GameSchema = SchemaFactory.createForClass(Game);

// A deleted game keeps its record but frees its number: the time of the deletion is part of the key (S10.2)
GameSchema.index({ number: 1, season: 1, deletedAt: 1 }, { unique: true });
// `DELETE /players/:id` asks whether the player has games (S12.4)
GameSchema.index({ 'statistics.playerId': 1 });
// The games of a fan (S10.141): his count and the best fans read the counted games by `fanIds`
GameSchema.index({ fanIds: 1, status: 1, deletedAt: 1 });
// Recent among the fans (S10.141): the counted games of the last six months
GameSchema.index({ status: 1, deletedAt: 1, playedAt: 1 });
// Everything with a tag (S14.2)
GameSchema.index({ tagIds: 1 }, { sparse: true });
// Unexpected wins (S10.236): the games by what the forecast gave the winner
GameSchema.index({ 'metadata.forecast.winnerExpected': 1 }, { sparse: true });
// The positions of every half (ADR 0031): «played LB» is one query on the list of halves
GameSchema.index({ 'statistics.halves.position': 1 });
GameSchema.index({ 'statistics.halves.positionDetail': 1 });
