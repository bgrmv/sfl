import {
  EnumPlayerPosition,
  POSITIONAL_DRAW_POINTS,
  halfBonus,
} from '@sfl/domain';
import { type RuleRef, type ScoringSystem } from './scoring-table';

const {
  Goalkeeper: GK,
  Defender: DEF,
  Midfielder: MID,
  Forward: FWD,
} = EnumPlayerPosition;

export interface ExampleLine {
  label: string;
  value: number;
}

/** One worked game of a player: the points are the sum of the lines, never typed by hand. */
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

type Draft = Omit<ScoringExample, 'points'>;

const total = (lines: ExampleLine[]) => lines.reduce((s, l) => s + l.value, 0);
const done = (d: Draft): ScoringExample => ({ ...d, points: total(d.lines) });

/** The actions of a case: the same in both systems, so written once a case. */
const ACTIONS = {
  assist: { label: 'Действия · 1 передача', value: 1 },
  goalFoot: { label: 'Действия · гол ногой', value: 1 },
  goalAndAssist: { label: 'Действия · гол ногой и передача', value: 2 },
  none: { label: 'Действия · ничего', value: 0 },
  h12: {
    label:
      'Действия · передача перед голом головой +2, пенальти +1, автогол −1',
    value: 2,
  },
} satisfies Record<string, ExampleLine>;

const half = (
  no: 1 | 2,
  role: string,
  outcome: 'won' | 'draw' | 'lost' | 'injured',
  value: number,
): ExampleLine => {
  const word = {
    won: 'победа',
    draw: 'ничья',
    lost: 'поражение',
    injured: 'травма — 0',
  }[outcome];
  return { label: `${no}-й тайм · ${role} · ${word}`, value };
};

function positional(): ExampleCategory[] {
  return [
    {
      id: 'whole',
      title: 'Весь матч одной ролью',
      note: 'Два тайма одной ролью: полный бонус роли, ничья +0,5.',
      examples: [
        done({
          id: 'H-01',
          title: 'Защитник, победа',
          meta: '3:1 (таймы 2:0, 1:1)',
          lines: [
            ACTIONS.assist,
            half(1, 'защитник', 'won', halfBonus(DEF, 'won')),
            half(2, 'защитник', 'won', halfBonus(DEF, 'won')),
          ],
          plusMinus: 2,
          winLoss: 1,
        }),
        done({
          id: 'H-02',
          title: 'Защитник, поражение',
          meta: '1:2 (таймы 0:1, 1:1)',
          lines: [
            ACTIONS.none,
            half(1, 'защитник', 'lost', halfBonus(DEF, 'lost')),
            half(2, 'защитник', 'lost', halfBonus(DEF, 'lost')),
          ],
          plusMinus: -1,
          winLoss: -1,
        }),
        done({
          id: 'H-03',
          title: 'Полузащитник, ничья',
          meta: '2:2 (таймы 1:2, 1:0)',
          lines: [
            ACTIONS.goalFoot,
            half(1, 'полузащитник', 'draw', halfBonus(MID, 'draw')),
            half(2, 'полузащитник', 'draw', halfBonus(MID, 'draw')),
          ],
          plusMinus: 0,
          winLoss: 0,
        }),
      ],
    },
    {
      id: 'position',
      title: 'Смена позиции в перерыве',
      note: 'Результат — матча, роль — своя в каждом тайме.',
      examples: [
        done({
          id: 'H-04',
          title: 'Защитник → нападающий, победа',
          meta: '2:1 (таймы 1:1, 1:0)',
          lines: [
            ACTIONS.goalAndAssist,
            half(1, 'защитник', 'won', halfBonus(DEF, 'won')),
            half(2, 'нападающий', 'won', halfBonus(FWD, 'won')),
          ],
          plusMinus: 1,
          winLoss: 1,
        }),
        done({
          id: 'H-05',
          title: 'Вратарь → полузащитник, поражение',
          meta: '0:2 (таймы 0:1, 0:1)',
          lines: [
            ACTIONS.none,
            half(1, 'вратарь', 'lost', halfBonus(GK, 'lost')),
            half(2, 'полузащитник', 'lost', halfBonus(MID, 'lost')),
          ],
          plusMinus: -2,
          winLoss: -1,
        }),
      ],
    },
    {
      id: 'injury',
      title: 'Травмы',
      note: 'Тайм с травмой — 0, в ± и баланс не идёт. Голы и передачи до травмы засчитываются.',
      examples: [
        done({
          id: 'H-06',
          title: 'Вратарь, травма во 2-м тайме',
          meta: '3:1 (таймы 1:0, 2:1)',
          lines: [
            ACTIONS.none,
            half(1, 'вратарь', 'won', halfBonus(GK, 'won')),
            half(2, 'вратарь', 'injured', halfBonus(GK, 'injured')),
          ],
          plusMinus: 1,
          winLoss: 0.5,
        }),
        done({
          id: 'H-07',
          title: 'Нападающий, гол и травма в 1-м тайме',
          meta: '1:2 (таймы 1:1, 0:1)',
          lines: [
            ACTIONS.goalFoot,
            half(1, 'нападающий', 'injured', halfBonus(FWD, 'injured')),
          ],
          plusMinus: 0,
          winLoss: 0,
        }),
        done({
          id: 'H-08',
          title: 'Защитник, травма в перерыве',
          meta: '1:1 (таймы 1:0, 0:1)',
          lines: [
            ACTIONS.none,
            half(1, 'защитник', 'draw', halfBonus(DEF, 'draw')),
          ],
          plusMinus: 1,
          winLoss: 0,
        }),
        done({
          id: 'H-09',
          title: 'Защитник → полузащитник, травма во 2-м тайме',
          meta: '1:3 (таймы 1:1, 0:2)',
          lines: [
            ACTIONS.none,
            half(1, 'защитник', 'lost', halfBonus(DEF, 'lost')),
            half(2, 'полузащитник', 'injured', halfBonus(MID, 'injured')),
          ],
          plusMinus: 0,
          winLoss: -0.5,
        }),
      ],
    },
    {
      id: 'switched',
      title: 'Переходящий игрок (игрок-трансфер) · особый случай',
      note: 'Каждый тайм — по счёту этого тайма для своей команды. ± и баланс — тоже по таймам.',
      examples: [
        done({
          id: 'H-10',
          title: 'Red защитник → Blue полузащитник',
          meta: 'Red 2:1 Blue (таймы 2:0, 0:1)',
          lines: [
            { label: 'Действия · 1 передача за Blue', value: 1 },
            half(1, 'Red · защитник · тайм 2:0', 'won', halfBonus(DEF, 'won')),
            half(
              2,
              'Blue · полузащитник · тайм 1:0',
              'won',
              halfBonus(MID, 'won'),
            ),
          ],
          plusMinus: 3,
          winLoss: 1,
        }),
        done({
          id: 'H-11',
          title: 'Red полузащитник → Blue нападающий',
          meta: 'Red 1:2 Blue (таймы 0:1, 1:1)',
          lines: [
            ACTIONS.none,
            half(
              1,
              'Red · полузащитник · тайм 0:1',
              'lost',
              halfBonus(MID, 'lost'),
            ),
            half(
              2,
              'Blue · нападающий · тайм 1:1',
              'draw',
              halfBonus(FWD, 'draw'),
            ),
          ],
          plusMinus: -1,
          winLoss: -0.5,
        }),
        done({
          id: 'H-16',
          title: 'Red защитник → Blue полузащитник, оба тайма проиграны',
          meta: 'Red 6:6 Blue (таймы 2:3, 4:3)',
          lines: [
            ACTIONS.none,
            half(
              1,
              'Red · защитник · тайм 2:3',
              'lost',
              halfBonus(DEF, 'lost'),
            ),
            half(
              2,
              'Blue · полузащитник · тайм 3:4',
              'lost',
              halfBonus(MID, 'lost'),
            ),
          ],
          plusMinus: -2,
          winLoss: -1,
        }),
      ],
    },
    {
      id: 'actions',
      title: 'Действия игрока',
      note: 'Голы и передачи не зависят от результата: складываются с бонусом.',
      examples: [
        done({
          id: 'H-12',
          title: 'Нападающий: передача на гол головой, пенальти, автогол',
          meta: '4:3 (таймы 2:2, 2:1)',
          lines: [
            ACTIONS.h12,
            half(1, 'нападающий', 'won', halfBonus(FWD, 'won')),
            half(2, 'нападающий', 'won', halfBonus(FWD, 'won')),
          ],
          plusMinus: 1,
          winLoss: 1,
        }),
      ],
    },
    {
      id: 'before',
      title: 'До S26/27 · позиция за матч',
      note: 'Старые матчи: позиция даёт полный бонус за матч, ничья +0,5 и здесь. Переходящий — по таймам, а пока его таймы не внесены — 0.',
      examples: [
        done({
          id: 'H-13',
          title: 'Защитник, победа (S25/26)',
          meta: '2:0',
          lines: [
            ACTIONS.assist,
            { label: 'Бонус защитника · победа', value: 3 },
          ],
          plusMinus: 2,
          winLoss: 1,
        }),
        done({
          id: 'H-14',
          title: 'Вратарь, ничья',
          meta: '1:1',
          lines: [
            ACTIONS.none,
            { label: 'Ничья · любая роль', value: POSITIONAL_DRAW_POINTS },
          ],
          plusMinus: 0,
          winLoss: 0,
        }),
        done({
          id: 'H-15',
          title: 'Переходящий, таймы не внесены, гол',
          meta: '2:2',
          lines: [
            ACTIONS.goalFoot,
            { label: 'Таймы не внесены · бонуса нет', value: 0 },
          ],
          plusMinus: 0,
          winLoss: 0,
        }),
        done({
          id: 'absent',
          title: 'Не пришёл',
          meta: 'любой счёт',
          lines: [{ label: 'Ничего, в том числе за ничью', value: 0 }],
          plusMinus: 0,
          winLoss: 0,
        }),
      ],
    },
  ];
}

/** ANCIENT: the points are the actions; ± and the balance by the whole game, by the halves for a transfer. */
function ancient(): ExampleCategory[] {
  const only = (
    id: string,
    title: string,
    meta: string,
    action: ExampleLine,
    plusMinus: number,
    winLoss: number,
    mark?: RuleRef,
  ): ScoringExample =>
    done({ id, title, meta, lines: [action], plusMinus, winLoss, mark });
  return [
    {
      id: 'whole',
      title: 'Весь матч',
      note: 'Результат в очки не идёт: только в ± и баланс.',
      examples: [
        only('H-01', 'Защитник, победа', '3:1', ACTIONS.assist, 2, 1),
        only('H-02', 'Защитник, поражение', '1:2', ACTIONS.none, -1, -1),
        only('H-03', 'Полузащитник, ничья', '2:2', ACTIONS.goalFoot, 0, 0),
      ],
    },
    {
      id: 'halves',
      title: 'Смена позиции и травмы',
      note: 'Таймы ничего не меняют: ± и баланс — по всему матчу, как будто сыграл весь.',
      examples: [
        only(
          'H-04',
          'Защитник → нападающий, победа',
          '2:1',
          ACTIONS.goalAndAssist,
          1,
          1,
        ),
        only(
          'H-05',
          'Вратарь → полузащитник, поражение',
          '0:2',
          ACTIONS.none,
          -2,
          -1,
        ),
        only('H-06', 'Вратарь, травма во 2-м тайме', '3:1', ACTIONS.none, 2, 1),
        only(
          'H-07',
          'Нападающий, гол и травма в 1-м тайме',
          '1:2',
          ACTIONS.goalFoot,
          -1,
          -1,
        ),
        only('H-08', 'Защитник, травма в перерыве', '1:1', ACTIONS.none, 0, 0),
        only(
          'H-09',
          'Защитник → полузащитник, травма',
          '1:3',
          ACTIONS.none,
          -2,
          -1,
        ),
      ],
    },
    {
      id: 'switched',
      title: 'Переходящий игрок · игрок-трансфер',
      note: 'Бонуса нет и здесь. ± и баланс — по таймам, каждый за свою команду; таймы не внесены (старые матчи) — 0.',
      examples: [
        only(
          'H-10',
          'Red → Blue, выиграл оба тайма',
          'Red 2:1 Blue (таймы 2:0, 0:1)',
          { label: 'Действия · 1 передача за Blue', value: 1 },
          3,
          1,
        ),
        only(
          'H-11',
          'Red → Blue',
          'Red 1:2 Blue (таймы 0:1, 1:1)',
          ACTIONS.none,
          -1,
          -0.5,
        ),
        only(
          'H-16',
          'Red → Blue, оба тайма проиграл',
          'Red 6:6 Blue (таймы 2:3, 4:3)',
          ACTIONS.none,
          -2,
          -1,
        ),
        only(
          'H-15',
          'Переходящий, таймы не внесены, гол (до S26/27)',
          '2:2',
          ACTIONS.goalFoot,
          0,
          0,
        ),
      ],
    },
    {
      id: 'actions',
      title: 'Действия игрока',
      note: 'Единственный источник очков.',
      examples: [
        only(
          'H-12',
          'Нападающий: передача на гол головой, пенальти, автогол',
          '4:3',
          ACTIONS.h12,
          1,
          1,
        ),
        only(
          'H-13',
          'Защитник, 1 передача (S25/26)',
          '2:0',
          ACTIONS.assist,
          2,
          1,
        ),
        only('H-14', 'Вратарь, ничего', '1:1', ACTIONS.none, 0, 0),
        only(
          'absent',
          'Не пришёл',
          'любой счёт',
          { label: 'Ничего', value: 0 },
          0,
          0,
        ),
      ],
    },
  ];
}

/** The worked examples of a system, by category: every rule of the table has one. */
export function scoringExamples(system: ScoringSystem): ExampleCategory[] {
  return system === 'Positional' ? positional() : ancient();
}
