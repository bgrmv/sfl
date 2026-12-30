import { teamColorLabel } from '@entities/team';
import { seasonLabel } from '@sfl/domain';
import {
  MVP_MEDAL_NAMES,
  type GameChangeDTO,
  type GameEventKind,
} from '@sfl/schemas';
import { dayText } from '@shared/lib/dates';

/** The names of the page: '' for a player or a team it does not know. */
export interface HistoryNames {
  player: (id: string) => string;
  team: (id: string) => string;
}

export interface ChangeLine {
  /** Who or what it is about: "Petrov", "Goal 2", "Game". */
  place: string;
  /** "goals by foot: 2 → 3". */
  text: string;
  /** The step of the wizard that shows it. */
  step: number;
}

type Value = GameChangeDTO['before'];
type GoalValue = Extract<Value, object>;

const GAME = 0;
const CAPTAINS = 1;
const DRAFT = 2;
const STATISTICS = 3;
const ORDER = 4;
const STORY = 5;

const GOAL_KIND: Record<GameEventKind, string> = {
  goal: 'Goal',
  head: 'Header',
  penalty: 'Penalty',
  own: 'Own goal',
};

const yesNo = (v: Value) => (v ? 'yes' : 'no');
const plain = (v: Value) => (v === null ? 'none' : String(v));
const half = (v: Value) =>
  v === null ? 'not played' : v === '' ? 'no position' : String(v);
const halfName = (v: Value) =>
  v === null ? 'none' : v === 1 ? '1st half' : '2nd half';
const halfTime = (v: Value) =>
  v === null
    ? 'not set'
    : v === 0
      ? 'before the first goal'
      : `after goal ${String(v)}`;

/** The fields with a value: the words, the step and how the value is said. */
const FIELDS: Record<
  string,
  { label: string; step: number; place?: string; say?: (v: Value) => string }
> = {
  number: { label: 'number', step: GAME },
  season: {
    label: 'season',
    step: GAME,
    say: v => seasonLabel(Number(v)),
  },
  playedAt: {
    label: 'date',
    step: GAME,
    say: v => dayText(String(v)),
  },
  skipped: { label: 'skipped week', step: GAME, say: yesNo },
  halfTimeAfter: {
    label: 'half-time',
    step: ORDER,
    place: 'Goal order',
    say: halfTime,
  },
  colour: {
    label: 'colour',
    step: CAPTAINS,
    say: v => teamColorLabel(v as string | null),
  },
  isCaptain: { label: 'captain', step: CAPTAINS, say: yesNo },
  isDual: { label: 'transfer player', step: DRAFT, say: yesNo },
  goalsByFoot: { label: 'goals by foot', step: STATISTICS },
  goalsByHead: { label: 'headers', step: STATISTICS },
  goalsByPenalty: { label: 'penalties', step: STATISTICS },
  goalsByOwn: { label: 'own goals', step: STATISTICS },
  assists: { label: 'assists', step: STATISTICS },
  isMVP: { label: 'MVP', step: STATISTICS, say: yesNo },
  mvpPlace: {
    label: 'MVP medal',
    step: STATISTICS,
    say: v =>
      v === null
        ? 'none'
        : (MVP_MEDAL_NAMES[v as 1 | 2 | 3] ?? String(v)).toLowerCase(),
  },
  injuredInHalf: { label: 'injury', step: STATISTICS, say: halfName },
  position: { label: 'position', step: STATISTICS },
  half1: { label: '1st half', step: STATISTICS, say: half },
  half2: { label: '2nd half', step: STATISTICS, say: half },
};

/** The fields a version does not copy: only the fact of a change. */
const TEXTS: Record<string, ChangeLine> = {
  kornatovskyLink: {
    place: 'Game',
    text: 'the link to the review was changed',
    step: GAME,
  },
  kornatovskyNote: {
    place: 'Game',
    text: 'the text of the review was changed',
    step: GAME,
  },
  finalScore: {
    place: 'Statistics',
    text: 'the written final score was changed',
    step: STATISTICS,
  },
  staffNote: { place: 'Game', text: 'the note was changed', step: GAME },
  look: { place: 'Game', text: 'the look was changed', step: GAME },
  skipReason: {
    place: 'Game',
    text: 'the reason of the skipped week was changed',
    step: GAME,
  },
  description: { place: 'Story', text: 'the story was changed', step: STORY },
  storyAuthorId: {
    place: 'Story',
    text: 'the author of the story was changed',
    step: STORY,
  },
  fanIds: { place: 'Story', text: 'the fans were changed', step: STORY },
};

/** A change of a game in words, with the step of the wizard that shows it (S10.158). */
export function changeLine(c: GameChangeDTO, names: HistoryNames): ChangeLine {
  if (TEXTS[c.field]) return TEXTS[c.field];
  const player = (id: string) => names.player(id) || 'Former player';

  if (c.field === 'goal') {
    const say = (v: Value, team = false) => {
      if (v === null) return 'none';
      const goal = v as GoalValue;
      return [
        GOAL_KIND[goal.kind] +
          (goal.attack
            ? ` after ${goal.attack === 'head' ? 'a header' : 'a shot by foot'}`
            : ''),
        player(goal.authorId),
        ...(goal.attackerId
          ? [
              `${goal.kind === 'own' ? 'last touch' : 'fouled'} ${player(goal.attackerId)}`,
            ]
          : []),
        ...(goal.assistIds.length
          ? [`assist ${goal.assistIds.map(player).join(', ')}`]
          : []),
        ...(team ? [names.team(goal.teamId)] : []),
      ].join(', ');
    };
    const sameWords = say(c.before) === say(c.after);
    return {
      place: `Goal ${c.goal}`,
      text: `${say(c.before, sameWords)} → ${say(c.after, sameWords)}`,
      step: ORDER,
    };
  }
  if (c.field === 'team' || c.field === 'firstTeam') {
    const say = (v: Value) =>
      v === null ? 'not in the game' : names.team(String(v)) || 'another team';
    const first = c.field === 'firstTeam';
    return {
      place: first ? 'Draft' : player(c.playerId ?? ''),
      text: `${first ? 'first pick' : 'team'}: ${say(c.before)} → ${say(c.after)}`,
      step: first ? CAPTAINS : DRAFT,
    };
  }

  const field = FIELDS[c.field] ?? { label: c.field, step: GAME };
  const say = field.say ?? plain;
  return {
    place:
      field.place ??
      (c.playerId
        ? player(c.playerId)
        : c.teamId
          ? names.team(c.teamId) || 'Team'
          : 'Game'),
    text: `${field.label}: ${say(c.before)} → ${say(c.after)}`,
    step: field.step,
  };
}
