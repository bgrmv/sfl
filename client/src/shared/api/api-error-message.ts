import {
  toApiIssue,
  type ApiError,
  type ApiIssue,
  type ZodIssueLike,
} from '@sfl/schemas';
import { language } from '@shared/i18n';
import { MESSAGE_TEXTS } from '@shared/i18n/messages';

const MAX_ISSUES = 5;

/** The names of the HTTP statuses, which the server answers when it has nothing to add. */
const BARE = /^(bad request|unauthorized|forbidden( resource)?|not found)$/i;

/**
 * The English of the server is the English of the site: there the message goes as it is. The
 * admin area is in English until S10.207, and its errors have no keys.
 */
const isEnglish = () =>
  language() === 'en' || /^\/admin(\/|$)/.test(location.pathname);

const pick = (texts: Record<string, string>, key?: string) =>
  key !== undefined && Object.hasOwn(texts, key) ? texts[key] : undefined;

/** One failed field, by its rule and its name; `null` when there is nothing to say. */
function issueText({ path, message, rule, limit }: ApiIssue): string | null {
  if (isEnglish()) {
    if (!message) return null;
    return path ? `${path}: ${message}` : message;
  }
  const t = MESSAGE_TEXTS();
  const field = path.split('.').at(-1) ?? '';
  const whole = pick(t.whole, field);
  if (whole) return whole;
  const name = pick(t.fields, field);
  // A rule of a newer server is told in general
  const say = Object.hasOwn(t.rules, rule ?? '')
    ? t.rules[rule ?? 'other']
    : t.rules.other;
  // Without a name "fill it in" says nothing about where
  return name ? `${name}: ${say(limit ?? 0)}` : null;
}

/** A field that the form itself found wrong, before the server was asked. */
export function formIssueText(issue: ZodIssueLike | undefined): string {
  if (!issue) return MESSAGE_TEXTS().codes.VALIDATION_FAILED;
  return (
    (isEnglish() ? issue.message : issueText(toApiIssue(issue))) ||
    MESSAGE_TEXTS().codes.VALIDATION_FAILED
  );
}

/**
 * The text of a failed call (see `toResult`) in the language of the page: by the fields, by the
 * reason, else by the general code. An unknown reason of a newer server gets the general phrase.
 */
export function apiErrorMessage(error: ApiError): string {
  const t = MESSAGE_TEXTS();
  const issues = (error.issues ?? [])
    .map(issueText)
    .filter((issue): issue is string => issue !== null);

  if (issues.length) {
    const shown = issues.slice(0, MAX_ISSUES).join('\n');
    const rest = issues.length - MAX_ISSUES;
    return rest > 0 ? `${shown}\n${t.moreIssues(rest)}` : shown;
  }
  const general = pick(t.codes, error.code) ?? t.broken;
  if (error.code === 'INTERNAL_ERROR' || error.code === 'TOO_MANY_REQUESTS')
    return general;
  if (isEnglish())
    return error.message && !BARE.test(error.message) ? error.message : general;
  return pick(t.reasons, error.reason) ?? general;
}
