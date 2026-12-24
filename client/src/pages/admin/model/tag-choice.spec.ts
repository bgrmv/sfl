import type { TagDTO } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { chosenLabels, tagChoices } from './tag-choice';

const tag = (label: string, aliases: string[] = []): TagDTO => ({
  id: label,
  label,
  slug: label.toLowerCase(),
  aliases,
  description: '',
  counts: { games: 1, players: 0, media: 0 },
});
const known = [tag('comeback', ['turnaround']), tag('hatTrick'), tag('rain')];

describe('the choice of tags from a pasted list', () => {
  it('takes the known tags, offers the known one for a slip, asks about a new one', () => {
    const { choices } = tagChoices(
      'turnaround, hatTrik, late winner',
      known,
      [],
    );
    expect(choices.map(c => [c.label, c.kind, c.take])).toEqual([
      ['turnaround', 'existing', 'comeback'],
      ['hatTrik', 'similar', 'hatTrick'],
      ['lateWinner', 'new', null],
    ]);
  });

  it('what the record has already is not offered, by an alias either', () => {
    expect(
      tagChoices('turnaround, rain', known, ['comeback']).choices,
    ).toHaveLength(1);
    expect(tagChoices('comeback, turnaround', known, []).choices).toHaveLength(
      1,
    );
  });

  it('tells what is not a tag', () => {
    expect(tagChoices('rain, камбэк', known, []).rejected).toEqual(['камбэк']);
  });

  it('the names to save: the old ones, then the taken ones, each once', () => {
    const { choices } = tagChoices('rain, late winner', known, []);
    choices[1].take = 'lateWinner';
    expect(chosenLabels(['hatTrick', 'rain'], choices)).toEqual([
      'hatTrick',
      'rain',
      'lateWinner',
    ]);
  });
});
