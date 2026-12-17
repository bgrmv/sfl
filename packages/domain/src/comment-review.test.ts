import { describe, expect, it } from 'vitest';

import { COMMENT_RATE, autoReviewComment } from './comment-review.js';

const now = new Date('2026-12-17T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const review = (text: string, recent: { text: string; at: Date }[] = []) =>
  autoReviewComment({ text, recent, now });

describe('autoReviewComment: the automatic stage before the moderator (S10.92)', () => {
  it('a plain comment is not marked', () => {
    expect(review('Great game, the second half was ours!')).toEqual([]);
  });

  it('a link is marked: spam brings people elsewhere', () => {
    expect(review('see https://spam.example')).toContain('link');
    expect(review('see www.spam.example')).toContain('link');
    expect(review('buy at cheap-boots.com now')).toContain('link');
    expect(review('the score was 3.2 in xG')).not.toContain('link');
  });

  it('a long comment is marked for a closer look', () => {
    expect(review('a'.repeat(601))).toContain('long');
    expect(review('a'.repeat(600))).not.toContain('long');
  });

  it('the same text again from the same person is a repeat, case and spaces aside', () => {
    expect(
      review('Great  game!', [{ text: 'great game!', at: minutesAgo(30) }]),
    ).toContain('repeat');
  });

  it('too many comments in a short time are marked', () => {
    const recent = Array.from({ length: COMMENT_RATE.limit }, (_, i) => ({
      text: `comment ${i}`,
      at: minutesAgo(i),
    }));
    expect(review('one more', recent)).toContain('rate');
    expect(
      review(
        'one more',
        recent.map(r => ({ ...r, at: minutesAgo(COMMENT_RATE.minutes + 1) })),
      ),
    ).not.toContain('rate');
  });
});
