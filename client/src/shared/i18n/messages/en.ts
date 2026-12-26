import {
  ERROR_REASONS,
  type ApiErrorCode,
  type ErrorReason,
  type IssueRule,
} from '@sfl/schemas';

/** `limit` is the number of characters of the rule. */
type RuleTexts = Record<IssueRule, (limit: number) => string>;

/**
 * What the site says about any action on any page: errors, confirmations, a lost connection
 * (S10.206). The errors are chosen by the key the server sends, so a new `ErrorReason` without a
 * translation does not compile.
 */
export interface MessageTexts {
  close: string;
  copied: string;
  idCopied: string;
  offline: string;
  server: string;
  sessionExpired: string;
  /** Something broke in the page itself. */
  broken: string;
  moreIssues: (count: number) => string;
  codes: Record<ApiErrorCode, string>;
  reasons: Record<ErrorReason, string>;
  /** The names of the fields of the visitor's forms, by the last part of the path. */
  fields: Record<
    'name' | 'surname' | 'nickname' | 'email' | 'text' | 'message',
    string
  >;
  rules: RuleTexts;
  /** The fields where any mistake needs the same whole sentence. */
  whole: Record<'consent' | 'birthDate', string>;
}

const OFFLINE = 'No connection to the server. Check the network and try again.';
const SERVER = 'Server error. Try again later.';

export const EN: MessageTexts = {
  close: 'Close',
  copied: 'Copied to clipboard',
  idCopied: 'ID copied to clipboard!',
  offline: OFFLINE,
  server: SERVER,
  sessionExpired: 'Your session has expired. Sign in again.',
  broken: 'Something went wrong. Reload the page if it persists.',
  moreIssues: count => `…and ${count} more`,
  codes: {
    BAD_REQUEST: 'It did not work. Check what you entered and try again.',
    VALIDATION_FAILED: 'Check what you entered and try again.',
    UNAUTHORIZED: 'Sign in to do this.',
    FORBIDDEN: 'You have no access to this.',
    NOT_FOUND: 'It is not here: it was removed or the address is wrong.',
    CONFLICT: 'The data has changed. Reload the page and try again.',
    TOO_MANY_REQUESTS: 'Too many attempts. Try again later.',
    INTERNAL_ERROR: SERVER,
    NETWORK_ERROR: OFFLINE,
  },
  reasons: ERROR_REASONS,
  fields: {
    name: 'Name',
    surname: 'Surname',
    nickname: 'Nickname',
    email: 'Email',
    text: 'Text',
    message: 'Message',
  },
  rules: {
    required: () => 'fill it in',
    too_short: limit => `at least ${limit} characters`,
    too_long: limit => `up to ${limit} characters`,
    email: () => 'enter a valid email',
    other: () => 'check what you entered',
  },
  whole: {
    consent: 'Agree to the privacy policy to continue',
    birthDate: 'A birth date between 1900 and today',
  },
};
