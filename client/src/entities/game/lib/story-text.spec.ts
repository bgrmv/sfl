import { describe, expect, it } from 'vitest';
import { paragraphsOf, textPreview } from './story-text';

describe('paragraphsOf', () => {
  it('an empty line starts a new paragraph, a single line break stays inside', () => {
    expect(paragraphsOf('One\nstill one\n\nTwo\r\n \r\n\n\nThree\n')).toEqual([
      'One\nstill one',
      'Two',
      'Three',
    ]);
  });

  it('no text, no paragraphs', () => {
    expect(paragraphsOf('')).toEqual([]);
    expect(paragraphsOf(' \n\n ')).toEqual([]);
  });
});

describe('textPreview', () => {
  it('a text that fits stays whole, without an ellipsis', () => {
    expect(textPreview(' A windy day. ', 20)).toEqual({
      text: 'A windy day.',
      cut: false,
    });
  });

  it('a long text ends at a whole word', () => {
    expect(textPreview('It rained from the first minute', 12)).toEqual({
      text: 'It rained…',
      cut: true,
    });
  });

  it('a word that ends exactly at the limit is kept; punctuation before the ellipsis is not', () => {
    expect(textPreview('It rained, and more', 9).text).toBe('It rained…');
    expect(textPreview('It rained, and more', 11).text).toBe('It rained…');
  });

  it('one endless word is cut by characters, an emoji is never halved', () => {
    expect(textPreview('⚽'.repeat(3) + '🥇'.repeat(9), 5).text).toBe(
      '⚽⚽⚽🥇🥇…',
    );
  });
});
