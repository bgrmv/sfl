import {
  EnumPlayerPosition,
  halfScores,
  playerGamePoints,
  playerPointsBreakdown,
  type GameInput,
  type PointsLine,
} from '@sfl/domain';
import { EXAMPLES, gameOf } from '@sfl/domain/halves-examples';
import {
  ROLE_NAME,
  signed,
  type RuleRef,
  type ScoringSystem,
} from './scoring-table';

export interface ExampleLine {
  label: string;
  value: number;
}

/** One worked game of a player, every number counted by `@sfl/domain` (S10.70). */
export interface ScoringExample {
  /** The example of docs/specs/halves.md (H-01…H-18), or a plain id. */
  id: string;
  title: string;
  /** The score of the game and of its halves. */
  meta: string;
  lines: ExampleLine[];
  points: number;
  plusMinus: number;
  winLoss: number;
  mark?: RuleRef;
}

export interface ExampleCategory {
  id: string;
  title: string;
  note: string;
  examples: ScoringExample[];
}

type GoalsLine = Extract<PointsLine, { kind: 'goals' }>;
type HalfLine = Extract<PointsLine, { kind: 'half' }>;

const PLAYER = 'p';
const TEAM_NAME: Record<string, string> = { red: 'Red', blue: 'Blue' };
const OUTCOME: Record<HalfLine['outcome'], string> = {
  won: 'победа',
  draw: 'ничья',
  lost: 'поражение',
  injured: 'травма — 0',
};

const roleName = (role: EnumPlayerPosition | null) =>
  role ? ROLE_NAME[role].toLowerCase() : 'без роли';

/** `Действия · гол ногой +1, передача +1`: what the player did, the points of each if several. */
function actionsLabel(line: GoalsLine): string {
  const done = [
    {
      name: 'гол ногой',
      count: line.goalsByFoot,
      points: playerGamePoints({ goalsByFoot: line.goalsByFoot }, 0),
    },
    {
      name: 'гол головой',
      count: line.goalsByHead,
      points: playerGamePoints({ goalsByHead: line.goalsByHead }, 0),
    },
    {
      name: 'пенальти',
      count: line.goalsByPenalty,
      points: playerGamePoints({ goalsByPenalty: line.goalsByPenalty }, 0, {
        penalties: line.penaltiesAfterHeader,
      }),
    },
    {
      name: 'передача',
      count: line.assists - line.assistsForHead,
      points: playerGamePoints(
        { assists: line.assists - line.assistsForHead },
        0,
      ),
    },
    {
      name: 'передача перед голом головой',
      count: line.assistsForHead,
      points: playerGamePoints(
        { assists: line.assistsForHead },
        line.assistsForHead,
      ),
    },
    {
      name: 'автогол',
      count: line.goalsByOwn,
      points: playerGamePoints({ goalsByOwn: line.goalsByOwn }, 0, {
        own: line.ownAfterHeader,
      }),
    },
  ].filter(a => a.count > 0);
  const words = done.map(a => {
    const name = a.count > 1 ? `${a.count} × ${a.name}` : a.name;
    return done.length > 1 ? `${name} ${signed(a.points)}` : name;
  });
  return `Действия · ${words.join(', ') || 'ничего'}`;
}

/** The team and the score of a half are named only when that half counts by its own score. */
function halfLabel(line: HalfLine, transfer: boolean, byOwnScore: boolean) {
  return [
    `${line.half}-й тайм`,
    transfer ? TEAM_NAME[line.teamId] : null,
    roleName(line.role),
    byOwnScore && line.outcome !== 'injured' && line.score
      ? `тайм ${line.score.join(':')}`
      : null,
    OUTCOME[line.outcome],
  ]
    .filter(Boolean)
    .join(' · ');
}

function metaOf(game: GameInput, transfer: boolean, withHalves: boolean) {
  const score = (by: Map<string, number>) =>
    `${by.get('red') ?? 0}:${by.get('blue') ?? 0}`;
  // With the divider before the first goal the second half is the whole game
  const whole = score(halfScores({ ...game, halfTimeAfter: 0 })![1]);
  const halves = withHalves ? halfScores(game) : null;
  return (
    (transfer && halves ? `Red ${whole} Blue` : whole) +
    (halves ? ` (таймы ${halves.map(score).join(', ')})` : '')
  );
}

function counted(
  system: ScoringSystem,
  id: string,
  title: string,
): ScoringExample {
  const { rows } = EXAMPLES[id];
  const game = gameOf(EXAMPLES[id]);
  const breakdown = playerPointsBreakdown(game, PLAYER);
  const result =
    system === 'Positional' ? breakdown.positional : breakdown.ancient;
  const transfer = rows.length > 1;
  const byOwnScore = transfer || rows.some(r => r.injured);
  return {
    id,
    title,
    meta: metaOf(game, transfer, transfer || system === 'Positional'),
    lines: result.lines.flatMap((line): ExampleLine[] => {
      if (line.kind === 'goals')
        return [{ label: actionsLabel(line), value: line.points }];
      if (line.kind === 'half')
        return [
          { label: halfLabel(line, transfer, byOwnScore), value: line.points },
        ];
      return [{ label: 'Бонус за матч', value: line.points }];
    }),
    points: result.totalPoints,
    plusMinus: result.plusMinus,
    winLoss: result.lastResult,
  };
}

/** A player without a row in the game: whatever the score, nothing. */
function absent(system: ScoringSystem, label: string): ScoringExample {
  const { ancient, positional } = playerPointsBreakdown(
    gameOf(EXAMPLES['H-01']),
    'nobody',
  );
  const result = system === 'Positional' ? positional : ancient;
  return {
    id: 'absent',
    title: 'Не пришёл',
    meta: 'любой счёт',
    lines: [{ label, value: result.totalPoints }],
    points: result.totalPoints,
    plusMinus: result.plusMinus,
    winLoss: result.lastResult,
  };
}

function positional(): ExampleCategory[] {
  const example = (id: string, title: string) =>
    counted('Positional', id, title);
  return [
    {
      id: 'whole',
      title: 'Весь матч одной ролью',
      note: 'Два тайма одной ролью: полный бонус роли, ничья +0,5.',
      examples: [
        example('H-01', 'Защитник, победа'),
        example('H-02', 'Защитник, поражение'),
        example('H-03', 'Полузащитник, ничья'),
      ],
    },
    {
      id: 'position',
      title: 'Смена позиции в перерыве',
      note: 'Результат — матча, роль — своя в каждом тайме.',
      examples: [
        example('H-04', 'Защитник → нападающий, победа'),
        example('H-05', 'Вратарь → полузащитник, поражение'),
      ],
    },
    {
      id: 'injury',
      title: 'Травмы',
      note: 'Тайм с травмой — 0, в ± и баланс не идёт. Доигранный тайм — по счёту этого тайма. Голы и передачи до травмы засчитываются.',
      examples: [
        example('H-06', 'Вратарь, травма во 2-м тайме'),
        example('H-07', 'Нападающий, гол и травма в 1-м тайме'),
        example('H-08', 'Защитник, травма в перерыве'),
        example('H-09', 'Защитник → полузащитник, травма во 2-м тайме'),
      ],
    },
    {
      id: 'switched',
      title: 'Переходящий игрок (игрок-трансфер) · особый случай',
      note: 'Каждый тайм — по счёту этого тайма для своей команды. ± и баланс — тоже по таймам.',
      examples: [
        example('H-10', 'Red защитник → Blue полузащитник, передача за Blue'),
        example('H-11', 'Red полузащитник → Blue нападающий'),
        example(
          'H-16',
          'Red защитник → Blue полузащитник, оба тайма проиграны',
        ),
      ],
    },
    {
      id: 'actions',
      title: 'Действия игрока',
      note: 'Голы и передачи не зависят от результата: складываются с бонусом.',
      examples: [
        example(
          'H-12',
          'Нападающий: передача на гол головой, пенальти, автогол',
        ),
      ],
    },
    {
      id: 'before',
      title: 'До S26/27 · новой системы нет',
      note: 'Позиций до S26/27 не было, поэтому новая система для старых сезонов не считается: их очки, ± и баланс — только по привычной системе, переключателя у них нет (решение владельца 21.12.2026, S10.127).',
      examples: [absent('Positional', 'Ничего, в том числе за ничью')],
    },
  ];
}

/** ANCIENT: the points are the actions; ± and the balance by the whole game, by the halves for a transfer. */
function ancient(): ExampleCategory[] {
  const example = (id: string, title: string) => counted('Ancient', id, title);
  return [
    {
      id: 'whole',
      title: 'Весь матч',
      note: 'Результат в очки не идёт: только в ± и баланс.',
      examples: [
        example('H-01', 'Защитник, победа'),
        example('H-02', 'Защитник, поражение'),
        example('H-03', 'Полузащитник, ничья'),
      ],
    },
    {
      id: 'halves',
      title: 'Смена позиции и травмы',
      note: 'Таймы ничего не меняют: ± и баланс — по всему матчу, как будто сыграл весь.',
      examples: [
        example('H-04', 'Защитник → нападающий, победа'),
        example('H-05', 'Вратарь → полузащитник, поражение'),
        example('H-06', 'Вратарь, травма во 2-м тайме'),
        example('H-07', 'Нападающий, гол и травма в 1-м тайме'),
        example('H-08', 'Защитник, травма в перерыве'),
        example('H-09', 'Защитник → полузащитник, травма'),
      ],
    },
    {
      id: 'switched',
      title: 'Переходящий игрок · игрок-трансфер',
      note: 'Бонуса нет и здесь. ± и баланс — по таймам, каждый за свою команду; таймы не внесены (старые матчи) — 0.',
      examples: [
        example('H-10', 'Red → Blue, выиграл оба тайма, передача за Blue'),
        example('H-11', 'Red → Blue'),
        example('H-16', 'Red → Blue, оба тайма проиграл'),
        example('H-15', 'Переходящий, таймы не внесены, гол (до S26/27)'),
      ],
    },
    {
      id: 'actions',
      title: 'Действия игрока',
      note: 'Единственный источник очков. Автогол очко не отнимает: в привычной системе автоголов нет.',
      examples: [
        example(
          'H-12',
          'Нападающий: передача на гол головой, пенальти, автогол',
        ),
        example('H-13', 'Защитник, 1 передача (S25/26)'),
        example('H-14', 'Вратарь, ничего'),
        absent('Ancient', 'Ничего'),
      ],
    },
  ];
}

/** The worked examples of a system, by category: every rule of the table has one. */
export function scoringExamples(system: ScoringSystem): ExampleCategory[] {
  return system === 'Positional' ? positional() : ancient();
}
