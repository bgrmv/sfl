import { seasonLabel } from '@sfl/domain';

import { escapeMarkup, PICTURE } from './page-head';
import type { PublicGame, PublicPlayer, PublicTeam } from './public-league';
import { dayText, positionText } from './texts';

// The board CaptainsPoster, section «3 · Link preview» (docs/design/canvas), colours of the dark theme
const C = {
  board: '#000',
  surface: '#16140F',
  border: '#2E2A20',
  text: '#F6F1E4',
  muted: '#B3AA94',
  accent: '#FFD21F',
  onAccent: '#0D0C0A',
};

interface TextStyle {
  size: number;
  fill?: string;
  font?: 'Oswald' | 'Inter';
  anchor?: 'start' | 'middle' | 'end';
  spacing?: number;
  /** The text is made smaller to fit. */
  max?: number;
}

/** The width of a letter in ems, of the wide Cyrillic ones: a name never leaves its place. */
const LETTER = { Oswald: 0.63, Inter: 0.68 };

function text(x: number, y: number, value: string, style: TextStyle): string {
  const { font = 'Oswald', anchor = 'start', spacing = 0 } = style;
  const letters = [...value].length || 1;
  const fits = style.max
    ? (style.max / letters - spacing) / LETTER[font]
    : style.size;
  const size = Math.max(14, Math.min(style.size, Math.floor(fits)));
  return `<text x="${x}" y="${y}" fill="${style.fill ?? C.text}" font-family="${font}" font-size="${size}" font-weight="700" text-anchor="${anchor}" letter-spacing="${spacing}">${escapeMarkup(value)}</text>`;
}

const svg = (...parts: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${PICTURE.width}" height="${PICTURE.height}"><rect width="100%" height="100%" fill="${C.board}"/>${parts.join('')}</svg>`;

const upper = (value: string) => value.toLocaleUpperCase('en');

export const defaultSvg = () =>
  svg(
    '<polygon points="0,0 520,0 380,630 0,630" fill="#2A2310"/>',
    `<rect x="60" y="150" width="240" height="240" fill="${C.accent}"/>`,
    text(180, 318, 'SFL', { size: 120, fill: C.onAccent, anchor: 'middle' }),
    text(360, 250, 'AMATEUR', { size: 84, spacing: 3 }),
    text(360, 340, 'FOOTBALL LEAGUE', { size: 84, spacing: 3 }),
    text(362, 410, 'A game every Saturday. Results, players, ratings.', {
      size: 28,
      fill: C.muted,
      font: 'Inter',
    }),
  );

function side(team: PublicTeam, x: number, anchor: 'start' | 'end') {
  const name = upper(team.captain ?? team.name);
  // "PAVEL S." stays in one line, a long name takes two of one size
  const cut = name.length > 10 ? name.lastIndexOf(' ') : -1;
  const lines = cut > 0 ? [name.slice(0, cut), name.slice(cut + 1)] : [name];
  const longest = Math.max(...lines.map(line => [...line].length));
  const size = Math.min(84, Math.floor((380 / longest - 2) / LETTER.Oswald));
  const top = lines.length > 1 ? 325 - size * 0.15 : 325;
  return [
    ...(team.captain
      ? [
          text(x, 158, 'TEAM', {
            size: 24,
            fill: C.muted,
            font: 'Inter',
            anchor,
            spacing: 3,
          }),
        ]
      : []),
    ...lines.map((line, i) =>
      text(
        x,
        Math.round(top + (i - (lines.length - 1) / 2) * size * 1.2),
        line,
        {
          size,
          anchor,
          spacing: 2,
        },
      ),
    ),
  ].join('');
}

/** A flap of the board of the score. */
const flap = (x: number, score: number) =>
  `<rect x="${x}" y="200" width="120" height="190" rx="8" fill="${C.surface}" stroke="${C.border}" stroke-width="2"/><rect x="${x}" y="294" width="120" height="2" fill="#000"/>` +
  text(x + 60, score > 9 ? 333 : 349, String(score), {
    size: score > 9 ? 105 : 150,
    fill: C.accent,
    anchor: 'middle',
  });

export const gameSvg = (game: PublicGame) =>
  svg(
    text(
      60,
      84,
      upper(
        `Game ${game.number} · ${seasonLabel(game.season)} · ${dayText(game.day)}`,
      ),
      { size: 26, fill: C.muted, font: 'Inter', spacing: 3 },
    ),
    side(game.teams[0], 60, 'start'),
    side(game.teams[1], 1140, 'end'),
    flap(470, game.teams[0].score),
    text(600, 318, ':', { size: 64, fill: C.muted, anchor: 'middle' }),
    flap(610, game.teams[1].score),
    `<rect y="520" width="1200" height="110" fill="${C.surface}"/>`,
    game.mvp.length
      ? text(60, 590, upper(`MVP · ${game.mvp.join(', ')}`), {
          size: 40,
          fill: C.accent,
          spacing: 2,
          max: game.mvp.length > 1 ? 1080 : 700,
        })
      : '',
    // Several people take the whole strip
    game.mvp.length > 1
      ? ''
      : text(1140, 588, 'SFL · EVERY SATURDAY', {
          size: 24,
          fill: C.muted,
          font: 'Inter',
          anchor: 'end',
          spacing: 3,
        }),
  );

const initials = (name: string) =>
  upper(
    name
      .split(/\s+/)
      .flatMap(word => /^\p{L}/u.exec(word)?.[0] ?? [])
      .slice(0, 2)
      .join(''),
  );

export function playerSvg(player: PublicPlayer) {
  const about = [
    ...(player.number ? [`№ ${player.number}`] : []),
    ...(player.position ? [positionText(player.position)] : []),
  ].join(' · ');
  const numbers: [string, number][] = [
    ['GAMES', player.games],
    ['GOALS', player.goals],
    ['ASSISTS', player.assists],
    ['MVP', player.mvp],
  ];
  return svg(
    `<rect x="60" y="60" width="240" height="240" fill="${C.accent}"/>`,
    text(180, 220, initials(player.name), {
      size: 110,
      fill: C.onAccent,
      anchor: 'middle',
    }),
    text(340, 185, upper(player.name), { size: 104, spacing: 3, max: 800 }),
    text(342, 255, upper(about), {
      size: 28,
      fill: C.accent,
      font: 'Inter',
      spacing: 2,
    }),
    ...numbers.map(([label, value], i) => {
      const x = 60 + i * 277;
      return (
        `<rect x="${x}" y="370" width="249" height="150" fill="${C.surface}" stroke="${C.border}" stroke-width="2"/>` +
        text(x + 24, 418, label, {
          size: 20,
          fill: C.muted,
          font: 'Inter',
          spacing: 2,
        }) +
        text(x + 24, 496, String(value), { size: 64, fill: C.accent })
      );
    }),
    text(60, 590, 'SFL · AMATEUR FOOTBALL LEAGUE', {
      size: 22,
      fill: C.muted,
      font: 'Inter',
      spacing: 3,
    }),
  );
}
