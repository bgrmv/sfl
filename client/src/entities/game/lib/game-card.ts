import {
  comebackFrom,
  isUpset,
  scoreTimeline,
  type GoalStep,
} from '@sfl/domain';
import type { GameEventKind, GameLook } from '@sfl/schemas';
import type { MvpPlace } from '@sfl/schemas';
import { teamColorVar } from '@entities/team/@x/game';
import { dayText } from '@shared/lib/dates';
import type { IGameDTO } from '../model/game';
import { EnumGameStatus } from '../model/game-status';
import type { NamedPerson } from '@shared/ui/kit';
import { withInvitedNames } from './invited-names';
import { captainOf, teamLabels } from './team-label';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAME_TEXTS } from '../i18n';

export interface GameSide {
  /** "Team Andy", or the colour of a team without a captain. */
  label: string;
  /** The nickname of the captain, where the space is narrow. */
  name: string;
  /** The CSS colour of the team itself, and of the text on it. */
  color: string;
  ink: string;
  score: number;
  /** "Kris ×2, Machine (pen.)"; empty without goals. */
  scorers: string;
  /** The people of `scorers`, as they go there. */
  scorerPeople: NamedPerson[];
  /** The player id of the captain. */
  captainId?: string;
}

export interface CourseGoal extends GoalStep {
  id: string;
  name: string;
  /** "header", "pen.", "own goal"; empty for a goal by foot. */
  mark: string;
  /** Goals ahead of the first draft after this goal; below zero the second is ahead. */
  lead: number;
}

/** A game as the views of the games page draw it (S10.181): the first draft, then the second. */
export interface GameCard {
  id: string;
  number: number;
  season: number;
  link: (string | number)[];
  date: string;
  ts: number;
  draft: boolean;
  sides: [GameSide, GameSide];
  score: [number, number];
  /** The place of the winner in `sides`; null in a draw. */
  winner: 0 | 1 | null;
  mvps: { id: string; name: string; place: MvpPlace | null }[];
  /** The goals in order; empty when the order is unknown or does not give the score. */
  course: CourseGoal[];
  /** Goals before the break; null when the half-time is unknown. */
  halfTimeAfter: number | null;
  comeback: number;
  /** What the game is remembered by: a comeback, a clean sheet, a draw; empty for the others. */
  note: string;
  /** What the forecast gave the winner of an unexpected win; null for the others (S10.238). */
  upset: number | null;
  look: GameLook;
}

/** A comeback is worth words when the winner was behind by two or more (GLOSSARY: Камбэк). */
const COMEBACK_NOTED = 2;

export function isUnpublished(status: string) {
  return status === EnumGameStatus.Draft || status === EnumGameStatus.Review;
}

function scorersOf(
  game: IGameDTO,
  teamId: string | undefined,
  nameOf: (id: string) => string,
): Pick<GameSide, 'scorers' | 'scorerPeople'> {
  const words = GAME_TEXTS().scorers;
  const rows = game.statistics.flatMap(s => {
    const person = { id: s.playerId, name: nameOf(s.playerId) };
    const own = s.goalsByOwn ?? 0;
    if (s.teamId !== teamId)
      // An own goal counts for the other team (GLOSSARY: Автогол)
      return own
        ? [{ person, text: `${person.name} (${words.own})`, goals: 0 }]
        : [];
    const head = s.goalsByHead ?? 0;
    const penalty = s.goalsByPenalty ?? 0;
    const goals = (s.goalsByFoot ?? 0) + head + penalty;
    if (!goals) return [];
    const count = (n: number, word: string) =>
      n ? [n === goals && n === 1 ? word : `${n}\u00A0${word}`] : [];
    const kinds = [
      ...count(head, words.head),
      ...count(penalty, words.penalty),
    ];
    return [
      {
        person,
        text:
          person.name +
          (goals > 1 ? ` ×${goals}` : '') +
          (kinds.length ? ` (${kinds.join(', ')})` : ''),
        goals,
      },
    ];
  });
  rows.sort((x, y) => y.goals - x.goals);
  return {
    scorers: rows.map(r => r.text).join(', '),
    scorerPeople: rows.map(r => r.person),
  };
}

export function gameCard(
  game: IGameDTO,
  players: ReadonlyMap<string, string>,
): GameCard {
  const names = withInvitedNames(players, [game]);
  const t = GAME_TEXTS();
  const league = LEAGUE_TEXTS();
  const nameOf = (id: string) => names.get(id) ?? league.unknown;
  const meta = game.metadata ?? {};
  const statistics = game.statistics ?? [];
  const aId =
    statistics.find(s => s.playerId === meta.captainFirstDraft && s.isCaptain)
      ?.teamId ?? game.teams[0]?.id;
  const bId = game.teams.find(t => t.id !== aId)?.id;
  const labels = teamLabels({ ...game, statistics }, id => names.get(id));
  const score: [number, number] = [
    meta.scoreFirstDraft ?? 0,
    meta.scoreSecondDraft ?? 0,
  ];
  const side = (id: string | undefined, at: 0 | 1): GameSide => {
    const place = game.teams.findIndex(t => t.id === id);
    const color = teamColorVar(
      game.teams[place]?.color,
      place < 0 ? at : place,
    );
    const label = (id && labels.get(id)) || '?';
    return {
      label,
      name: label.startsWith(league.teamPrefix)
        ? label.slice(league.teamPrefix.length)
        : label,
      color,
      ink: color.replace('--sfl-', '--sfl-on-'),
      score: score[at],
      captainId: captainOf({ statistics }, id),
      ...scorersOf({ ...game, statistics }, id, nameOf),
    };
  };

  const events = game.events ?? [];
  const steps = scoreTimeline(events, [aId, bId], game.halfTimeAfter ?? null);
  const last = steps.at(-1);
  // An old game may have only a part of its goals in order: half a course would lie
  const whole = !!last && last.a === score[0] && last.b === score[1];
  const words = t.scorers;
  const markOf = (kind: GameEventKind, weight: number) =>
    kind === 'goal' ? '' : words[kind] + (weight === 2 ? ', +2' : '');
  const course = whole
    ? steps.map((step, i) => ({
        ...step,
        id: events[i].authorId,
        name: nameOf(events[i].authorId),
        mark: markOf(events[i].kind, step.weight),
        lead: step.a - step.b,
      }))
    : [];
  const comeback = comebackFrom(course);
  const winner = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
  // The score at the worst moment, the goals of the winner first
  const deep = course.find(s => Math.abs(s.lead) === comeback && s.lead);
  const worst = deep && [deep.a, deep.b].sort((x, y) => x - y).join(':');
  const places = new Map(statistics.map(s => [s.playerId, s.mvpPlace]));

  return {
    id: game.id,
    number: game.number,
    season: game.season,
    link: ['/games/details', game.season, game.number],
    date: dayText(game.playedAt),
    ts: game.playedAt.getTime(),
    draft: isUnpublished(game.status),
    upset: isUpset(meta.forecast?.winnerExpected)
      ? meta.forecast!.winnerExpected!
      : null,
    look: game.look ?? 'plain',
    sides: [side(aId, 0), side(bId, 1)],
    score,
    winner,
    mvps: ((meta.mvpListIds ?? []) as string[])
      .flatMap(id => {
        const name = names.get(id);
        const place = (places.get(id) ?? null) as MvpPlace | null;
        return name ? [{ id, name, place }] : [];
      })
      .sort((x, y) => (x.place ?? 9) - (y.place ?? 9)),
    course,
    halfTimeAfter: whole ? (game.halfTimeAfter ?? null) : null,
    comeback,
    note:
      comeback >= COMEBACK_NOTED
        ? t.comeback(worst ?? '')
        : winner === null
          ? t.draw
          : Math.min(...score) === 0
            ? t.cleanSheet
            : '',
  };
}
