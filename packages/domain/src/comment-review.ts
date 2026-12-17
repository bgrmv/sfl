/**
 * The automatic stage of the check of a comment (S10.92, ADR 0027): marks what the
 * moderator should look at closely. It never publishes or rejects by itself: every
 * comment of a person still waits for the moderator.
 */
export type CommentFlag = 'link' | 'long' | 'repeat' | 'rate';

/** More than `limit` comments in `minutes` minutes is too fast for a conversation. */
export const COMMENT_RATE = { limit: 5, minutes: 10 } as const;

/** Longer than this is unusual for a comment on a game. */
export const COMMENT_LONG = 600;

const LINK =
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|lv|io|info|xyz|top|site|shop|biz|me)\b)/i;

const normal = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

export function autoReviewComment(input: {
  text: string;
  /** The earlier comments of the same person, any status. */
  recent: readonly { text: string; at: Date }[];
  now: Date;
}): CommentFlag[] {
  const { text, recent, now } = input;
  const flags: CommentFlag[] = [];
  if (LINK.test(text)) flags.push('link');
  if (text.length > COMMENT_LONG) flags.push('long');
  if (recent.some(r => normal(r.text) === normal(text))) flags.push('repeat');
  const since = now.getTime() - COMMENT_RATE.minutes * 60_000;
  if (recent.filter(r => r.at.getTime() >= since).length >= COMMENT_RATE.limit)
    flags.push('rate');
  return flags;
}
