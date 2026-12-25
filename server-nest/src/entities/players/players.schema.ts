import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import {
  EnumPlayerStatus,
  PLAYER_NOTE_MAX,
  PLAYER_START_YEAR_MIN,
} from '@sfl/schemas';
import { User } from '../users';

import mongoose from 'mongoose';
import {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  TPlayerMetadata,
} from '@sfl/domain';

export interface ServerPlayer {
  id: string;
  nickname: string;
  status?: EnumPlayerStatus;
  number?: number;
  user: mongoose.Types.UUID;
  metadata: TPlayerMetadata;

  position?: EnumPlayerPosition;
  positionDetail?: EnumPlayerPositionDetail;
  /** Who keeps players only: tells namesakes apart (S10.106). */
  note?: string;
  /** Who keeps players only: the first calendar year in the league (S10.184). */
  startYear?: number;
  /** The seasons of the captains tournament he plays (S10.138). */
  tournamentSeasons?: number[];
  /** The photo an admin set (S15.4). */
  photo?: string;
}

export interface ClientPlayer {
  id: string;

  number: number;
  avatar: number;

  nickname: string;
  name: string;
  surname: string;

  totalGames: number;
  draws: number;
  lostGames: number;
  wonGames: number;
  maxWinStreak: number;
  maxLostStreak: number;

  user: User;

  metadata: TPlayerMetadata;
}

export { EnumPlayerStatus };

export enum EnumPlayerCollection {
  Player = 'players',
  Test = '_players_tests',
}

const transform = (_doc, ret: Record<string, any>) => {
  ret.id = ret._id;
  delete ret._id;
  delete ret._gen;
  delete ret.createdAt;
  delete ret.updatedAt;
  delete ret.user?.password;
  return ret;
};

@Schema({
  versionKey: '_gen',
  id: true,
  // Dates are kept; the API does not show them yet (S3.33)
  timestamps: true,
  toObject: {
    transform,
  },
  toJSON: {
    transform,
  },
})
export class Player implements ServerPlayer {
  @ApiProperty()
  id: string;

  @ApiProperty()
  @Prop({
    type: String,
    required: true,
  })
  nickname: string;

  @ApiProperty({ required: false })
  @Prop({
    type: String,
    enum: EnumPlayerStatus,
    default: EnumPlayerStatus.Inactive,
  })
  status?: EnumPlayerStatus;

  @ApiProperty({ required: false })
  @Prop({ type: String, enum: EnumPlayerPosition, index: true })
  position?: EnumPlayerPosition;

  @ApiProperty({ required: false, enum: EnumPlayerPositionDetail })
  @Prop({ type: String, enum: EnumPlayerPositionDetail, index: true })
  positionDetail?: EnumPlayerPositionDetail;

  @ApiProperty({ required: false })
  @Prop({ type: Number, isInteger: true })
  number?: number;

  /** Who keeps players only: tells namesakes apart (S10.106). */
  @ApiProperty({ required: false })
  @Prop({ type: String, default: '', maxlength: PLAYER_NOTE_MAX })
  note?: string;

  /** Who keeps players only: the first calendar year in the league (S10.184). */
  @ApiProperty({ required: false })
  @Prop({ type: Number, min: PLAYER_START_YEAR_MIN })
  startYear?: number;

  /** The seasons (end years) of the captains tournament he plays (S10.138). */
  @ApiProperty({ required: false, type: [Number] })
  @Prop({ type: [Number], default: [], index: true })
  tournamentSeasons?: number[];

  /** The photo an admin set (S15.4): `avatars/<key>`, changed only by `/players/:id/photo`. */
  @ApiProperty({ required: false })
  @Prop({ type: String })
  photo?: string;

  /** The tags of the player (S14.2, ADR 0033): changed only by `PUT /players/:id/tags`. */
  @Prop({ type: [mongoose.Schema.Types.ObjectId], default: undefined })
  tagIds?: mongoose.Types.ObjectId[];

  @ApiProperty()
  @Prop({
    type: mongoose.Types.UUID,
    ref: User.name,
    required: true,
    unique: true,
  })
  user: mongoose.Types.UUID;

  @Prop({ type: Object, required: false, default: {} })
  metadata: TPlayerMetadata;
}

export const PlayerSchema = SchemaFactory.createForClass(Player);
PlayerSchema.index({ tagIds: 1 }, { sparse: true });
