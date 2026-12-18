// One declaration of the values the client and the server exchange.
// The words are the ones of GLOSSARY.md.

/**
 * Role of a player in a game: the class of a position (GLOSSARY: Position).
 * The score bonus depends on the role only. The direction inside a role is
 * `EnumPlayerPositionDetail` (see `positions.ts`).
 */
export enum EnumPlayerPosition {
  Goalkeeper = 'GK',
  Defender = 'DEF',
  Midfielder = 'MID',
  Forward = 'FWD',
}

/** Direction inside a role: the specialisation of a position (GLOSSARY: Position). A goalkeeper has none. */
export enum EnumPlayerPositionDetail {
  RightBack = 'RB',
  CentreBack = 'CB',
  LeftBack = 'LB',
  RightMidfielder = 'RM',
  DefensiveMidfielder = 'DM',
  CentralMidfielder = 'CM',
  AttackingMidfielder = 'AM',
  LeftMidfielder = 'LM',
  RightForward = 'RF',
  CentreForward = 'CF',
  LeftForward = 'LF',
}

/** State of the record of a game (GLOSSARY: Game status). */
export enum EnumGameStatus {
  New = 'new',
  Draft = 'draft',
  Published = 'published',
  /** A week without a game: no statistics, outside every rating. */
  Skipped = 'skipped',
}

/** Shirt colour that tells the two teams of a game apart. */
export enum EnumTeamColor {
  /** BMW (S10.97). */
  Yellow = 'YELLOW',
  /** HONDA. */
  Red = 'RED',
  /** The old colour of BMW: stays valid until the migration `team-colors` ran on prod. */
  White = 'WHITE',
}

/** State of a player in the league. */
export enum EnumPlayerStatus {
  Deceased = 'DECEASED',
  Retired = 'RETIRED',
  Inactive = 'INACTIVE',
  Injured = 'INJURED',
  Active = 'ACTIVE',
}
