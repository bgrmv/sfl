import { NOTIFICATION_KINDS, type NotificationDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { notificationLine } from './notification-line';

const one = (over: Partial<NotificationDTO> = {}): NotificationDTO => ({
  id: 'n1',
  kind: 'changed',
  game: { id: 'g1', number: 12, season: 2026 },
  by: 'Ivan',
  count: 1,
  at: '2026-12-25T10:00:00.000Z',
  read: false,
  ...over,
});

describe('notificationLine (S10.159)', () => {
  it('collapsed: how many times and who was the last', () => {
    expect(notificationLine(one({ count: 7 }))).toMatchObject({
      text: 'Game 12 changed',
      details: 'S25/26 · 7 times · last by Ivan',
    });
    expect(notificationLine(one()).details).toBe('S25/26 · by Ivan');
  });

  it('every kind names the game and leads to it', () => {
    const texts = NOTIFICATION_KINDS.map(kind => {
      const line = notificationLine(one({ kind }));
      expect(line.link.slice(1)).toEqual(['2026', '12']);
      return line.text;
    });
    expect(new Set(texts).size).toBe(NOTIFICATION_KINDS.length);
    expect(texts.every(t => t.startsWith('Game 12'))).toBe(true);
  });

  it('opens the right place: the review, the questions, the edits, the page of the game', () => {
    const at = (kind: NotificationDTO['kind']) => {
      const { link, query } = notificationLine(one({ kind }));
      return [link[0], query];
    };
    expect(at('confirm')).toEqual(['/admin/wizard', { step: 'review' }]);
    expect(at('reply')).toEqual(['/admin/wizard', { check: 'questions' }]);
    expect(at('changed')).toEqual(['/admin/wizard', { check: 'edits' }]);
    expect(at('published')).toEqual(['/games/details', {}]);
    // The page of a game is off: the staff still reads it in the wizard
    expect(notificationLine(one({ kind: 'published' }), false).link[0]).toBe(
      '/admin/wizard',
    );
  });

  it('a friendly game has a name instead of a number (S10.228)', () => {
    const line = notificationLine(
      one({ game: { id: 'f', number: 20261231, season: 2027 } }),
    );
    expect(line.text).toBe('The friendly game changed');
    expect(line.link).toEqual(['/admin/wizard', '2027', '20261231']);
  });
});
