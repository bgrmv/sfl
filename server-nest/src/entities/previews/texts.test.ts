import { describe, expect, it } from 'vitest';

import type { PublicGame, PublicPlayer } from './public-league';
import { defaultSvg, gameSvg, playerSvg } from './preview-svg';
import { gameText, playerText } from './texts';

const game = (more: Partial<PublicGame> = {}): PublicGame => ({
  season: 2026,
  number: 7,
  day: '2026-11-14',
  changedAt: '2026-11-14T12:00:00.000Z',
  teams: [
    { captain: 'Ivan Petrov', name: 'Team Ivan Petrov', score: 4 },
    { name: 'Red', score: 12 },
  ],
  mvp: ['Oleg K.'],
  ...more,
});
const player = (more: Partial<PublicPlayer> = {}): PublicPlayer => ({
  id: '1',
  name: 'Ivan Petrov',
  number: 9,
  position: 'FWD',
  games: 1,
  goals: 2,
  assists: 1,
  mvp: 0,
  ...more,
});
const words = (svg: string) =>
  [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
const sizeOf = (svg: string, word: string) =>
  Number(new RegExp(`font-size="(\\d+)"[^>]*>${word}<`).exec(svg)?.[1]);

describe('the texts of a link (S10.78)', () => {
  it('a game: the score, the day and the MVP, when there is one', () => {
    const { title, description } = gameText(game());
    expect(title).toContain('Team Ivan Petrov 4:12 Red · Game 7');
    expect(description).toContain('Saturday, 14 November 2026. MVP: Oleg K.');
    expect(gameText(game({ mvp: [] })).description).not.toContain('MVP');
  });

  it('a player: the number and the position, and the career in right words', () => {
    const { title, description } = playerText(player());
    expect(title).toBe('Ivan Petrov · No. 9, forward');
    expect(description).toContain('1 game, 2 goals, 1 assist, 0 MVP awards.');
  });

  it('a player without a number, a position and games is only a name', () => {
    const { title, description } = playerText(
      player({ number: undefined, position: undefined, games: 0 }),
    );
    expect(title).toBe('Ivan Petrov');
    expect(description).toBe(
      'Ivan Petrov, a player of the Sand Football League.',
    );
    expect(playerText(player({ position: 'GK' })).title).toContain(
      'goalkeeper',
    );
  });
});

describe('the pictures of a link (S10.78)', () => {
  it('a long name of a captain takes two lines, a short one stays in one', () => {
    expect(words(gameSvg(game()))).toEqual(
      expect.arrayContaining(['TEAM', 'IVAN', 'PETROV', 'RED', '4', '12']),
    );
    const short = game({
      teams: [
        { captain: 'Pavel S.', name: 'Team Pavel S.', score: 0 },
        { name: 'Red', score: 1 },
      ],
    });
    expect(words(gameSvg(short))).toContain('PAVEL S.');
  });

  it('a score of two digits is smaller, to fit its flap', () => {
    const svg = gameSvg(game());
    expect(sizeOf(svg, '12')).toBeLessThan(sizeOf(svg, '4'));
  });

  it('several MVPs take the whole strip, no MVP leaves it to the league', () => {
    const several = words(gameSvg(game({ mvp: ['Oleg K.', 'Ivan P.'] })));
    expect(several).toContain('MVP · OLEG K., IVAN P.');
    expect(several).not.toContain('SFL · EVERY SATURDAY');
    const none = words(gameSvg(game({ mvp: [] })));
    expect(none.join()).not.toContain('MVP');
    expect(none).toContain('SFL · EVERY SATURDAY');
  });

  it('a player: initials, the career, and a long name made smaller', () => {
    const svg = playerSvg(player());
    expect(words(svg)).toEqual(
      expect.arrayContaining(['IP', 'IVAN PETROV', '№ 9 · FORWARD', 'GAMES']),
    );
    expect(words(svg)).toContain('SFL · SAND FOOTBALL LEAGUE');
    const long = 'KONSTANTIN KONSTANTINOPOLSKY';
    expect(sizeOf(playerSvg(player({ name: long })), long)).toBeLessThan(
      sizeOf(svg, 'IVAN PETROV'),
    );
  });

  it('a name cannot leave the text of a picture', () => {
    const svg = playerSvg(
      player({ name: '<image href="x"/>', number: undefined, position: '' }),
    );
    expect(svg).not.toContain('<image');
  });

  it('the league has a picture of its own', () => {
    expect(words(defaultSvg())).toContain('FOOTBALL LEAGUE');
  });
});
