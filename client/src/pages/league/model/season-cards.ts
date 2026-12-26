import {
  allSeasons,
  rankingRows,
  seasonTotals,
  type PlayerLike,
  type RankingRow,
} from '@entities/player';
import { seasonEnded, weeksInSeason } from '@sfl/domain';
import type { SeasonDrafts } from '@sfl/schemas';
import { seasonLabel } from '@shared/lib/season-label';
import {
  systemOfSeason,
  type RatingSystemName,
} from '@shared/store/rating-system.store';

/** On the first Saturdays many are equal: the card names a few and counts the rest. */
const NAMES_SHOWN = 3;

export interface People {
  shown: RankingRow[];
  more: number;
}

export interface SeasonBest {
  title: string;
  people: People;
  value: number;
}

export interface SeasonCard {
  /** The end year. */
  key: string;
  label: string;
  goesOn: boolean;
  /** The other system is chosen, but this season has only the ancient one (S10.127). */
  ancientOnly: boolean;
  /** The first of the ranking and who has as many points (GLOSSARY «Место»). */
  leader: RankingRow | null;
  points: string;
  equal: People;
  /** `52`, or `9 of 52` while the season goes on. */
  games: string;
  perGame: string;
  players: number;
  drafts: SeasonDrafts | null;
  bests: SeasonBest[];
}

const people = (rows: readonly RankingRow[]): People => ({
  shown: rows.slice(0, NAMES_SHOWN),
  more: Math.max(0, rows.length - NAMES_SHOWN),
});

const pointsText = (points: number) => {
  const rounded = Math.round(points * 100) / 100;
  return `${rounded} ${rounded === 1 ? 'point' : 'points'}`;
};

const BESTS: readonly [string, (row: RankingRow) => number][] = [
  ['Top scorer', r => r.goals],
  ['Most assists', r => r.assists],
  ['Most MVP', r => r.mvp],
  ['Most games', r => r.days],
];

function bestsOf(rows: readonly RankingRow[]): SeasonBest[] {
  const byName = [...rows].sort((a, b) => a.name.localeCompare(b.name));
  return BESTS.flatMap(([title, pick]) => {
    const value = Math.max(0, ...rows.map(pick));
    return value
      ? [
          {
            title,
            people: people(byName.filter(r => pick(r) === value)),
            value,
          },
        ]
      : [];
  });
}

/** Every season as a card, the newest first (S10.193). */
export function seasonCards(
  players: readonly PlayerLike[],
  drafts: readonly SeasonDrafts[],
  chosen: RatingSystemName,
  today: Date,
): SeasonCard[] {
  return allSeasons(players).map(key => {
    const season = Number(key);
    const system = systemOfSeason(chosen, key);
    const rows = rankingRows(players, key, system);
    const [leader, ...equal] = rows.filter(r => r.rank === 1);
    const totals = seasonTotals(players, key);
    const goesOn = !seasonEnded(season, [], today);
    return {
      key,
      label: seasonLabel(key),
      goesOn,
      ancientOnly: system !== chosen,
      leader: leader ?? null,
      points: leader ? pointsText(leader.pts) : '',
      equal: people(equal),
      games: goesOn
        ? `${totals.games} of ${weeksInSeason(season)}`
        : String(totals.games),
      perGame: totals.games ? (totals.goals / totals.games).toFixed(1) : '0',
      players: totals.players,
      drafts: drafts.find(d => d.season === season) ?? null,
      // The numbers of the best do not depend on the system, the people are of the whole season
      bests: bestsOf(rankingRows(players, key, 'Ancient')),
    };
  });
}
