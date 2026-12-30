import {
  EnumGameStatus,
  gameCard,
  type GameCard,
  type IGameDTO,
} from '@entities/game';
import {
  outcomesOf,
  seasonMetadata,
  winRun,
  type PlayerLike,
  type RatingSystem,
} from '@entities/player';
import type { RibbonCell } from '@shared/ui/kit';
import { byName } from '@shared/i18n';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { HOME_TEXTS } from '../i18n';

/** The last game and the four before it, the newest first; drafts are not on Home. */
export function lastGames(
  games: readonly IGameDTO[],
  names: ReadonlyMap<string, string>,
  count = 5,
): GameCard[] {
  return games
    .filter(g => g.status === EnumGameStatus.Published)
    .sort((a, b) => b.playedAt.getTime() - a.playedAt.getTime())
    .slice(0, count)
    .map(g => gameCard(g, names));
}

export interface Run {
  id: string;
  name: string;
  no: number | null;
  /** Wins in a row that still go on. */
  wins: number;
}

/** One win is not a run. */
const RUN_FROM = 2;

export function winRuns(
  players: readonly PlayerLike[],
  key: string,
  system: RatingSystem,
  count = 5,
): Run[] {
  return players
    .flatMap(p => {
      const m = seasonMetadata(p, key);
      const wins = m ? winRun(outcomesOf(m, system).outcomes) : 0;
      return wins >= RUN_FROM
        ? [{ id: p.id, name: p.displayName, no: p.number ?? null, wins }]
        : [];
    })
    .sort((a, b) => b.wins - a.wins || byName(a.name, b.name))
    .slice(0, count);
}

export type StripMark =
  'won' | 'yellow' | 'red' | 'draw' | 'waiting' | 'skipped' | 'next' | 'rest';

/** The captain of the winners, as the strip draws him. */
export interface StripFace {
  id: string;
  name: string;
  letters: string;
  src: string | null;
  deceased: boolean;
}

type People = ReadonlyMap<
  string,
  { label: string; letters: string; avatar: string | null; deceased?: boolean }
>;

function markOf(cell: RibbonCell): StripMark {
  switch (cell.state) {
    case 'played':
      return cell.side === 0 ? 'yellow' : cell.side === 1 ? 'red' : 'draw';
    case 'skipped':
      return 'skipped';
    case 'next':
      return 'next';
    case 'future':
      return 'rest';
    default:
      return 'waiting';
  }
}

function faceOf(cell: RibbonCell, people: People): StripFace | undefined {
  const id = cell.state === 'played' ? cell.captain : undefined;
  const person = id ? people.get(id) : undefined;
  return id && person
    ? {
        id,
        name: person.label,
        letters: person.letters,
        src: person.avatar,
        deceased: !!person.deceased,
      }
    : undefined;
}

function wordsOf(cell: RibbonCell): string {
  const { ribbon } = KIT_TEXTS();
  if (!cell.score) return ribbon.states[cell.state];
  const result =
    cell.side == null ? ribbon.draw : ribbon.won(cell.winner ?? cell.mark);
  return `${cell.score}, ${result}`;
}

export interface SeasonStrip {
  played: number;
  total: number;
  cells: {
    number: number;
    mark: StripMark;
    title: string;
    link: string | null;
    face?: StripFace;
  }[];
  legend: { mark: StripMark; text: string; face?: StripFace }[];
}

/**
 * The season in one strip (S10.199): a mark per Saturday. A win is the face of the captain of the
 * winners (S10.233); when he is not known, the colour of the team.
 */
export function seasonStrip(
  ribbon: readonly RibbonCell[],
  people: People = new Map(),
): SeasonStrip {
  const { marks, wins } = HOME_TEXTS().season;
  const { game } = LEAGUE_TEXTS();
  const cells = ribbon.map(c => {
    const face = faceOf(c, people);
    return {
      number: c.number,
      mark: face ? ('won' as const) : markOf(c),
      title: [game(c.number), c.date, wordsOf(c)].join(' · '),
      link: c.link,
      ...(face ? { face } : {}),
    };
  });
  const count = (mark: StripMark) => cells.filter(c => c.mark === mark).length;

  const winners = new Map<string, { face: StripFace; wins: number }>();
  for (const { face } of cells) {
    if (face)
      winners.set(face.id, {
        face,
        wins: (winners.get(face.id)?.wins ?? 0) + 1,
      });
  }
  return {
    played: ribbon.filter(c => c.state === 'played').length,
    total: ribbon.length,
    cells,
    legend: [
      ...[...winners.values()]
        .sort((a, b) => b.wins - a.wins || byName(a.face.name, b.face.name))
        .map(w => ({ mark: 'won' as const, text: wins(w.wins), face: w.face })),
      ...(Object.keys(marks) as (keyof typeof marks)[])
        .filter(mark => count(mark))
        .map(mark => ({
          mark,
          text: mark === 'next' ? marks[mark] : `${marks[mark]} ${count(mark)}`,
        })),
    ],
  };
}
