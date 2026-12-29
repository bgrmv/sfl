import { seasonLabel } from '@sfl/domain';

import type { PageText } from './site-pages';
import type { PublicGame, PublicPlayer } from './public-league';

const POSITIONS: Record<string, string> = {
  GK: 'Goalkeeper',
  DEF: 'Defender',
  MID: 'Midfielder',
  FWD: 'Forward',
};
export const positionText = (position: string) => POSITIONS[position] ?? '';

/** `14 November 2026`, as the whole site writes a day (S10.175). */
export const dayText = (day: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(day));

const weekday = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(day),
  );

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

export const scoreText = ({ teams: [a, b] }: PublicGame) =>
  `${a.name} ${a.score}:${b.score} ${b.name}`;

export function gameText(game: PublicGame): PageText {
  const { mvp } = game;
  return {
    title: `${scoreText(game)} · Game ${game.number}, ${seasonLabel(game.season)}`,
    description: [
      `${weekday(game.day)}, ${dayText(game.day)}.`,
      ...(mvp.length ? [`MVP: ${mvp.join(', ')}.`] : []),
      'Teams, goals, assists and the story of the game of the SFL amateur football league.',
    ].join(' '),
  };
}

export function playerText(player: PublicPlayer): PageText {
  const about = [
    ...(player.number ? [`No. ${player.number}`] : []),
    ...(player.position ? [positionText(player.position).toLowerCase()] : []),
  ].join(', ');
  return {
    title: about ? `${player.name} · ${about}` : player.name,
    description: player.games
      ? `${player.name} in the SFL amateur football league: ${count(player.games, 'game')}, ${count(player.goals, 'goal')}, ${count(player.assists, 'assist')}, ${count(player.mvp, 'MVP award')}. Form, positions and results by season.`
      : `${player.name}, a player of the SFL amateur football league.`,
  };
}
