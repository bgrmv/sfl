import {
  roleInfo,
  type PlayerPair,
  type PlayerProfileDTO,
  type PlayerRecord,
  type PlayerStyleAxis,
} from '@sfl/schemas';
import { EnumTeamColor, teamColorLabel, teamColorVar } from '@entities/team';
import type { RadarAxis } from '@shared/ui/kit';

const AXES: Record<PlayerStyleAxis['axis'], string> = {
  goals: 'Goals',
  assists: 'Assists',
  headers: 'Headers',
  wins: 'Wins',
  mvp: 'MVP',
  presence: 'Presence',
};

const percent = (part: number, whole: number) =>
  Math.round((part / whole) * 100);

/** Wins, draws and losses, and the share of wins (GLOSSARY «Исходы сезона»). */
const recordOf = (r: PlayerRecord) => ({
  rec: `${r.won}–${r.draws}–${r.lost}`,
  pct: percent(r.won, r.games),
});

export const radarAxes = (style: readonly PlayerStyleAxis[]): RadarAxis[] =>
  style.map(s => ({ t: AXES[s.axis], a: s.value, b: s.average }));

/** Opponents or allies with the person of each; one the page does not know is left out. */
export const pairRows = <P extends { id: string }>(
  pairs: readonly PlayerPair[],
  players: readonly P[],
) =>
  pairs.flatMap(pair => {
    const player = players.find(p => p.id === pair.playerId);
    return player ? [{ player, ...recordOf(pair) }] : [];
  });

export const colorRows = (colors: PlayerProfileDTO['ancient']['colors']) =>
  (
    [
      [EnumTeamColor.Yellow, colors.yellow],
      [EnumTeamColor.Red, colors.red],
    ] as const
  )
    .filter(([, record]) => record.games)
    .map(([color, record]) => ({
      name: teamColorLabel(color),
      color: teamColorVar(color),
      ...recordOf(record),
    }));

export const positionRows = (positions: PlayerProfileDTO['positions']) => {
  const all = positions.reduce((sum, p) => sum + p.games, 0);
  return positions.map(p => ({
    ...p,
    name: roleInfo(p.role)?.name ?? p.role,
    pct: percent(p.games, all),
  }));
};
