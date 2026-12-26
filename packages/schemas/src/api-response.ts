// The answer of the API is a `Result<T, ApiError>` (see result.ts). The error
// follows the idea of RFC 9457: status, a stable code, a message.
import * as z from 'zod/mini';

import { ERROR_REASON_KEYS } from './error-reasons.js';
import type { Result, SerializedResult } from './result.js';

/** What a field broke, for the text in the language of the person (S10.206). */
export const ISSUE_RULES = [
  'required',
  'too_short',
  'too_long',
  'email',
  'other',
] as const;
export type IssueRule = (typeof ISSUE_RULES)[number];

/** One failed field of a request. `path` is dotted: `statistics.2.position`. */
export const apiIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
  rule: z.optional(z.enum(ISSUE_RULES)),
  /** The number of characters of `too_short` and `too_long`. */
  limit: z.optional(z.int()),
});

/** What is read of an issue of zod, classic or mini. */
export interface ZodIssueLike {
  path: readonly PropertyKey[];
  message: string;
  code?: string;
  origin?: string;
  format?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
}

function ruleOf(issue: ZodIssueLike): Pick<ApiIssue, 'rule' | 'limit'> {
  if (issue.origin === 'string' && issue.code === 'too_small') {
    const limit = Number(issue.minimum);
    return limit > 1 ? { rule: 'too_short', limit } : { rule: 'required' };
  }
  if (issue.origin === 'string' && issue.code === 'too_big')
    return { rule: 'too_long', limit: Number(issue.maximum) };
  if (issue.code === 'invalid_format' && issue.format === 'email')
    return { rule: 'email' };
  return { rule: 'other' };
}

/** An issue of zod as the API sends it; the forms of the client use it for their own check. */
export const toApiIssue = (issue: ZodIssueLike): ApiIssue => ({
  path: issue.path.map(String).join('.'),
  message: issue.message,
  ...ruleOf(issue),
});

/** Stable, machine-readable error codes. The client branches on them, not on texts. */
export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
  /** The request did not reach the server. Set by the client, never by the API. */
  'NETWORK_ERROR',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  /** Same number as the HTTP status. */
  status: z.int(),
  code: z.enum(API_ERROR_CODES),
  /** For the developer; a person reads the text of `reason`, `issues` or `code`. */
  message: z.string(),
  /** What exactly happened: the errors a visitor may meet have it (S10.206). */
  reason: z.optional(z.enum(ERROR_REASON_KEYS)),
  /** Only for `VALIDATION_FAILED`. */
  issues: z.optional(z.array(apiIssueSchema)),
});

export type ApiIssue = z.infer<typeof apiIssueSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;

/**
 * What every endpoint answers: `{ ok: true, data }` or `{ ok: false, error }`.
 * The HTTP status stays meaningful: 2xx for `ok: true`, 4xx and 5xx otherwise.
 */
export type ApiResponse<T> = SerializedResult<T, ApiError>;

/** Result of an API call inside the client and the server code. */
export type ApiResult<T> = Result<T, ApiError>;

/** Code for an HTTP status, when the thrower gave none. */
export function apiErrorCodeFor(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'TOO_MANY_REQUESTS';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST';
  }
}
