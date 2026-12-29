/**
 * The errors a visitor may meet, beside the general `ApiErrorCode` (S10.206). The key is a
 * contract: the client chooses the text of its language by it, so a key is never renamed. The
 * English text is what the API says in `message`. Errors of the staff have no key yet: the
 * admin area is in English (S10.207).
 */
export const ERROR_REASONS = {
  ACCOUNT_BLOCKED: 'The account is blocked',
  ACCOUNT_CLOSED: 'The account is closed',
  ADMIN_LEAVES:
    'An administrator cannot delete the own account: pass the role on first',
  ALREADY_EXISTS: 'The record already exists',
  CALENDAR_CLOSED: 'The calendar of the games is closed',
  CLAIM_DECIDED: 'The claim is already decided',
  CLAIM_NOT_FOUND: 'The claim is not found',
  CLAIM_WAITING: 'You already have a claim waiting',
  COMMENT_NOT_FOUND: 'The comment is not found',
  GAME_NOT_FOUND: 'Game is not found',
  GOOGLE_NO_PHOTO: 'The Google account has no photo',
  GOOGLE_PHOTO_BROKEN: 'The Google photo cannot be read',
  GOOGLE_SILENT: 'Google does not answer, try again later',
  INVALID_ID: 'Invalid id',
  INVALID_SEASON: 'Invalid season',
  LINKED_TO_PLAYER: 'You are already linked to a player',
  NO_GAME_AHEAD: 'There is no game ahead',
  NOTIFICATION_NOT_FOUND: 'The notification is not found',
  PHOTO_DAMAGED: 'The photo is damaged and cannot be read',
  PHOTO_FORMAT:
    'Only JPEG, PNG, WebP and GIF photos are accepted. A photo of an iPhone (HEIC) must be saved as JPEG first',
  PHOTO_NOT_FOUND: 'The photo is not found',
  PHOTO_REQUIRED: 'A photo is required (field "file")',
  PHOTO_TOO_LARGE: 'The photo has too many pixels: up to 50 megapixels',
  PLAYER_CLOSED: 'The account of the player is closed',
  PLAYER_NOT_FOUND: 'Player is not found',
  PLAYER_TAKEN: 'The player already has an account',
  TAG_NOT_FOUND: 'The tag is not found',
  USER_NOT_FOUND: 'User is not found',
} as const;
export type ErrorReason = keyof typeof ERROR_REASONS;
export const ERROR_REASON_KEYS = Object.keys(ERROR_REASONS) as ErrorReason[];
