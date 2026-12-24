import type { TagDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { tagPrompt, type TagFacts } from './wizard-tags';

const facts = (over: Partial<TagFacts> = {}): TagFacts => ({
  season: 2026,
  number: 20,
  teams: ['BMW', 'HONDA'],
  score: [5, 4],
  captains: ['Falcon', 'Viper'],
  rows: [
    { name: 'Falcon', goals: 3, byHead: 1, own: 0, assists: 1, mvp: true },
    { name: 'Quiet', goals: 0, byHead: 0, own: 0, assists: 0, mvp: false },
  ],
  story: '',
  review: 'A cold day.',
  ...over,
});
const tag = (label: string, games: number): TagDTO => ({
  id: label,
  label,
  slug: label.toLowerCase(),
  aliases: [],
  description: '',
  counts: { games, players: 1, media: 0 },
});

describe('the text for a chat', () => {
  it('has the score, who did something, the review and the tags of games', () => {
    const text = tagPrompt(facts(), [tag('comeback', 2), tag('founder', 0)]);
    expect(text).toContain('BMW 5 : 4 HONDA');
    expect(text).toContain('- Falcon: goals 3 (by head 1), assists 1, MVP');
    expect(text).not.toContain('Quiet');
    expect(text).toContain('Review:\nA cold day.');
    expect(text).toContain('Existing tags: comeback\n');
    expect(text).not.toContain('founder');
  });

  it('says that the game is the first or the last of the season', () => {
    expect(tagPrompt(facts({ number: 1 }), [])).toContain(
      'first game of the season',
    );
    // S25/26 has 52 Saturdays
    expect(tagPrompt(facts({ number: 52 }), [])).toContain(
      'last game of the season',
    );
    expect(tagPrompt(facts(), [])).not.toMatch(
      /(first|last) game of the season/,
    );
  });

  it('an empty story or review leaves no heading', () => {
    expect(tagPrompt(facts({ review: ' ' }), [])).not.toMatch(/Review:|Story:/);
  });
});
