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

/**
 * Direction inside a role: a side of the pitch or a depth (GLOSSARY: Position, ADR 0032).
 * Sea and dune are sides of the pitch itself, they stay when the teams change ends.
 * Hold and attack belong to a midfielder only; a goalkeeper has none.
 */
export enum EnumPlayerPositionDetail {
  Sea = 'SEA',
  Hold = 'HOLD',
  Center = 'CENTER',
  Attack = 'ATTACK',
  Dune = 'DUNE',
}

/** State of the record of a game (GLOSSARY: Game status). */
export enum EnumGameStatus {
  New = 'new',
  Draft = 'draft',
  /** The creator confirmed the draft: it waits for the vote of another person (S10.142). */
  Review = 'review',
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

/** A game of the league counts in the ratings, a friendly one does not (S10.227). */
export const GAME_KINDS = ['league', 'friendly'] as const;
export type GameKind = (typeof GAME_KINDS)[number];

/** How the card and the page of a game are dressed (S10.230); it says nothing about what counts. */
export const GAME_LOOKS = ['plain', 'new-year'] as const;
export type GameLook = (typeof GAME_LOOKS)[number];
