import { describe, expect, it } from 'vitest';
import {
  digestByDay,
  digestOf,
  filterByArea,
  type ReleaseChange,
  type ReleaseNote,
} from './release-notes';

const release = (
  version: string,
  areas: (string | undefined)[],
): ReleaseNote => ({
  version,
  date: '2026-12-05',
  title: `Release ${version}`,
  changes: areas.map(area => ({
    kind: 'New',
    area: area as ReleaseNote['changes'][number]['area'],
    text: `${area}`,
    stories: [],
  })),
});

describe('release notes', () => {
  it('filters the changes by area and drops releases left without changes', () => {
    const list = [
      release('1.1.0', ['Admin', 'Design']),
      release('1.0.0', ['Statistics']),
    ];

    const result = filterByArea(list, 'Admin');

    expect(result.map(r => r.version)).toEqual(['1.1.0']);
    expect(result[0].changes.map(c => c.area)).toEqual(['Admin']);
  });
  it('shows everything without a filter', () => {
    const list = [release('1.0.0', ['Statistics', undefined])];
    expect(filterByArea(list, null)).toEqual(list);
  });
});

describe('release notes for people first (S10.195)', () => {
  const change = (
    kind: ReleaseChange['kind'],
    area: ReleaseChange['area'],
    text: string,
    story = 'S10.1',
  ): ReleaseChange => ({
    kind,
    area,
    text,
    stories: [{ id: story, path: `E10-product-features/${story}.md` }],
  });
  const note = (
    version: string,
    date: string,
    ...changes: ReleaseChange[]
  ): ReleaseNote => ({ version, date, title: `Release ${version}`, changes });

  it('parts what people notice from the work of organisers and the technical', () => {
    const digest = digestOf(
      note(
        '1.0.0',
        '2026-12-25',
        change('Under the hood', 'Statistics', 'tests', 'S2.1'),
        change('New', 'Admin', 'a table of the admin'),
        change('Fixed', undefined, 'a fix for everybody'),
        change('New', 'Statistics', 'a chart'),
      ),
      null,
    );

    expect(digest.people.map(c => c.text)).toEqual([
      'a chart',
      'a fix for everybody',
    ]);
    expect(digest.organisers.map(c => c.text)).toEqual([
      'a table of the admin',
    ]);
    expect(digest.technical.map(c => c.text)).toEqual(['tests']);
    expect(digest.stories.map(s => s.id)).toEqual(['S2.1', 'S10.1']);
  });

  it('joins the releases of a day; the ones without news for people stand apart', () => {
    const days = digestByDay(
      [
        note('1.3.0', '2026-12-25', change('New', 'Admin', 'a')),
        note('1.2.0', '2026-12-25', change('New', 'Players', 'b')),
        note('1.1.0', '2026-12-24', change('Under the hood', undefined, 'c')),
      ],
      null,
    );

    expect(days.map(d => d.date)).toEqual(['2026-12-25', '2026-12-24']);
    expect(days[0].news.map(r => r.version)).toEqual(['1.2.0']);
    expect(days[0].quiet.map(r => r.version)).toEqual(['1.3.0']);
    expect(days[1].news).toEqual([]);
    expect(days[1].quiet.map(r => r.version)).toEqual(['1.1.0']);
  });

  it('shows the changes of the chosen area, Admin too, and nothing else', () => {
    const days = digestByDay(
      [
        note(
          '1.1.0',
          '2026-12-25',
          change('New', 'Admin', 'a'),
          change('New', 'Players', 'b'),
        ),
        note('1.0.0', '2026-12-24', change('New', 'Players', 'c')),
      ],
      'Admin',
    );

    expect(days.length).toBe(1);
    expect(days[0].news[0].people.map(c => c.text)).toEqual(['a']);
    expect(days[0].news[0].organisers).toEqual([]);
  });
});
