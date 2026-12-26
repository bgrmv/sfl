import { ERROR_REASONS, type ErrorReason } from '@sfl/schemas';

/**
 * The body of an exception with a stable key beside the English text (S10.206):
 * `throw new NotFoundException(refusal('PLAYER_NOT_FOUND'))`. The client says it in the language
 * of the person. Every error that a guest or a USER may meet is thrown this way.
 */
export const refusal = (reason: ErrorReason) => ({
  message: ERROR_REASONS[reason],
  reason,
});
