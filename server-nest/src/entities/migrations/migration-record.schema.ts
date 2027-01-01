import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * The ledger of the data migrations (S10.88): one document per migration, so the state of a
 * database is read from the database. It travels with a copy of production (`db:pull-prod`),
 * so a dev copy shows what was run on prod. Holds counts only, never a value of a document.
 */
@Schema({ collection: 'migrations', versionKey: false })
export class MigrationRecord {
  /** The name of the migration, the same as its route. */
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Date, required: true })
  firstAppliedAt: Date;

  @Prop({ type: Date, required: true })
  lastAppliedAt: Date;

  /** How many times it was applied (a repeatable migration is applied again and again). */
  @Prop({ type: Number, required: true })
  runs: number;

  /** Numbers and flags of the last report, arrays are reduced to their length. */
  @Prop({ type: Object })
  lastReport?: Record<string, number | boolean>;
}

export const MigrationRecordSchema =
  SchemaFactory.createForClass(MigrationRecord);

export type MigrationKind = 'once' | 'repeatable';

/** Every migration of the code: what the status shows even before the first run. */
export const KNOWN_MIGRATIONS: readonly {
  name: string;
  kind: MigrationKind;
  story: string;
  description: string;
}[] = [
  {
    name: 'recalculate-games',
    kind: 'repeatable',
    story: 'S3.14',
    description:
      'metadata of the games and totals of the players by the current rules',
  },
  {
    name: 'drop-passwords-and-emails',
    kind: 'once',
    story: 'S8.19',
    description:
      'password hashes are removed, emails too except of Google accounts and admins; the email index becomes sparse; googleSub becomes identities',
  },
  {
    name: 'migrate-positions',
    kind: 'once',
    story: 'S10.88',
    description: 'forward role FRWD becomes FWD in players and games',
  },
  {
    name: 'positions-sea-dune',
    kind: 'once',
    story: 'S10.113',
    description:
      'directions become sides of the pitch in players and games.statistics[]: LB/LM/LF → SEA, RB/RM/RF → DUNE, CB/CM/CF → CENTER, DM → HOLD, AM → ATTACK',
  },
  {
    name: 'split-positions-by-half',
    kind: 'once',
    story: 'S10.107',
    description:
      'every row of games.statistics[] without halves gets both halves in its position (ADR 0031)',
  },
  {
    name: 'set-game-author',
    kind: 'once',
    story: 'S10.89',
    description: 'games saved before createdBy get the first of their editors',
  },
  {
    name: 'move-round-review',
    kind: 'once',
    story: 'S10.98',
    description:
      'games.link becomes kornatovskyLink; the old note, description and notes join into kornatovskyNote, description starts empty for the story',
  },
  {
    name: 'team-colors',
    kind: 'once',
    story: 'S10.97',
    description:
      'BMW is yellow: the colour WHITE becomes YELLOW in teams and in games.teams[]',
  },
  {
    name: 'game-review-status',
    kind: 'once',
    story: 'S10.142',
    description:
      'a draft confirmed by its creator is on review; the earlier votes of other people are dropped',
  },
  {
    name: 'drop-player-captain-flag',
    kind: 'once',
    story: 'S10.135',
    description:
      'the hand-set isCaptain leaves the player cards: the captain is who led a team in a game',
  },
  {
    name: 'copy-nickname-to-user',
    kind: 'once',
    story: 'S10.155',
    description:
      'the nickname is of the person: players.nickname is copied to users.nickname when the user has none; an own one and a taken one stay',
  },
  {
    name: 'show-birthdays',
    kind: 'once',
    story: 'S10.234',
    description:
      'a person with a birth date and no choice yet shows the day and the month; the stored hidden stays unless includeHidden',
  },
  {
    name: 'media-copies',
    kind: 'once',
    story: 'S15.3',
    description:
      'media.playerId becomes playerIds, the season is taken from the game, WebP copies without EXIF are made of the stored photos',
  },
  {
    name: 'forecast-backfill',
    kind: 'once',
    story: 'S10.148',
    description:
      'published games without metadata.forecast get it by the careers before each game; a stored one stays',
  },
  {
    name: 'recalculate-forecasts',
    kind: 'repeatable',
    story: 'S10.236',
    description:
      'metadata.forecast of every published game by the previous season and the games of its own before it, with the points, the squads and the percent of the winner',
  },
  {
    name: 'rename-football-terms',
    kind: 'once',
    story: 'S10.87',
    description:
      'passes, goalsByLeg, goalsByAuto, isTransfer in games.statistics[] become assists, goalsByFoot, goalsByOwn, isDual',
  },
  {
    name: 'ensure-roles',
    kind: 'repeatable',
    story: 'S8.24',
    description:
      'the roles of the hierarchy (ADMIN, EDITOR, MODERATOR, USER) exist in the roles collection; the present ones are kept',
  },
  {
    name: 'promote-moderators-to-editor',
    kind: 'once',
    story: 'S8.25',
    description:
      'every person whose highest role is MODERATOR becomes EDITOR; their sessions end',
  },
  {
    name: 'keep-highest-role',
    kind: 'once',
    story: 'S10.96',
    description:
      'a person with several roles keeps the highest one; their sessions end',
  },
  {
    name: 'ensure-permissions',
    kind: 'repeatable',
    story: 'S8.28',
    description:
      'every action of the catalog has its threshold in the permissions collection; the stored ones are kept',
  },
];
