import {
  EnumPlayerPosition,
  POSITIONAL_DRAW_POINTS,
  ROLE_BONUS,
  halfBonus,
  playerGamePoints,
} from '@sfl/domain';
import type { RuleMarkKind } from '@shared/ui/kit';

const {
  Goalkeeper: GK,
  Defender: DEF,
  Midfielder: MID,
  Forward: FWD,
} = EnumPlayerPosition;

export type ScoringSystem = 'Ancient' | 'Positional';

/** `+1,5`, `−2`, `0`: points with a real minus sign and a Russian decimal comma. */
export function signed(value: number) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return sign + String(Math.abs(value)).replace('.', ',');
}

export interface RuleRef {
  kind: RuleMarkKind;
  /** The issue of docs/specs/halves.md, «Как считается сейчас в коде». */
  code: string;
}

/** One line of the table «Action · Win · Draw · Loss · Points · ± · Баланс · Description». */
export interface ScoringRow {
  id: string;
  action: string;
  /** The role badge of a position row. */
  role?: EnumPlayerPosition;
  /** Points by the result of the game; null — the column does not apply. */
  win: number | null;
  draw: number | null;
  loss: number | null;
  points: string;
  plusMinus: string;
  lr: string;
  description: string;
  mark?: RuleRef;
  /** A text in place of the three result cells, when one number does not fit. */
  span?: string;
  /** A formula with worked examples: a row of its own under the row. */
  formula?: Formula;
}

/** One half of a formula: which half and what decides it. */
export interface FormulaTerm {
  half: string;
  rule: string;
}

export interface FormulaHalf {
  text: string;
  value: number;
}

/** A worked example of a formula: two halves and their sum, the sum never typed by hand. */
export interface FormulaExample {
  label: string;
  first: FormulaHalf;
  second: FormulaHalf;
  total: number;
}

export interface Formula {
  terms: [FormulaTerm, FormulaTerm];
  examples: FormulaExample[];
}

export interface ScoringGroup {
  id: string;
  title: string;
  note?: string;
  mark?: RuleRef;
  /** A group with rules of its own: framed apart, with this label. */
  special?: string;
  rows: ScoringRow[];
}

export const ROLE_NAME: Record<EnumPlayerPosition, string> = {
  [GK]: 'Вратарь',
  [DEF]: 'Защитник',
  [MID]: 'Полузащитник',
  [FWD]: 'Нападающий',
};

const MATCH_LR = '+1 / 0 / −1';
const MATCH_PM = 'счёт матча';

/** A row of an event of a player: the points do not depend on the result. */
function actionRow(
  id: string,
  action: string,
  points: number,
  description: string,
  mark?: RuleRef,
): ScoringRow {
  return {
    id,
    action,
    win: points,
    draw: points,
    loss: points,
    points: points ? `${signed(points)} за каждый` : 'не даёт',
    plusMinus: '—',
    lr: '—',
    description,
    mark,
  };
}

/*
 * The actions of each system are written out apart on purpose: today they weigh the same,
 * but a rule of one system must change without touching the other.
 */
function positionalActions(): ScoringGroup {
  return {
    id: 'actions',
    title: 'Действия игрока · POSITIONAL',
    note: 'Не зависят от результата и от таймов: засчитываются всегда, и до травмы тоже. Идут в очки вместе с бонусом роли.',
    rows: [
      actionRow(
        'assist',
        'Передача',
        playerGamePoints({ assists: 1 }, 0),
        'Партнёр забил после вашей передачи.',
      ),
      actionRow(
        'assist-head',
        'Передача перед голом головой',
        playerGamePoints({ assists: 1 }, 1),
        'Передача, после которой забили головой. Считается, только если внесён порядок голов.',
        { kind: 'note', code: 'M-01' },
      ),
      actionRow(
        'goal-foot',
        'Гол ногой',
        playerGamePoints({ goalsByFoot: 1 }, 0),
        'Обычный гол.',
      ),
      actionRow(
        'goal-head',
        'Гол головой',
        playerGamePoints({ goalsByHead: 1 }, 0),
        'Весит вдвое: в очках и в счёте матча.',
      ),
      actionRow(
        'first-goal',
        'Первый и победный гол',
        0,
        'Считаются отдельно, очков пока не дают.',
        { kind: 'note', code: 'M-09' },
      ),
    ],
  };
}

function ancientActions(): ScoringGroup {
  return {
    id: 'actions',
    title: 'Действия игрока · ANCIENT',
    note: 'Единственный источник очков: результат матча в очки не идёт. Таймы ничего не меняют. Пенальти, автоголов и травм в привычной системе нет: их отмечают с S26/27, см. блок NEW в POSITIONAL.',
    rows: [
      actionRow(
        'assist',
        'Передача',
        playerGamePoints({ assists: 1 }, 0),
        'Партнёр забил после вашей передачи.',
      ),
      actionRow(
        'assist-head',
        'Передача перед голом головой',
        playerGamePoints({ assists: 1 }, 1),
        'Передача, после которой забили головой. Считается, только если внесён порядок голов.',
        { kind: 'note', code: 'M-01' },
      ),
      actionRow(
        'goal-foot',
        'Гол ногой',
        playerGamePoints({ goalsByFoot: 1 }, 0),
        'Обычный гол.',
      ),
      actionRow(
        'goal-head',
        'Гол головой',
        playerGamePoints({ goalsByHead: 1 }, 0),
        'Весит вдвое: в очках и в счёте матча.',
      ),
      actionRow(
        'first-goal',
        'Первый и победный гол',
        0,
        'Считаются отдельно, очков пока не дают.',
        { kind: 'note', code: 'M-09' },
      ),
    ],
  };
}

/** What the league records only from S26/27 (owner 2026-12-22): the old seasons have none of it. */
function positionalNew(): ScoringGroup {
  return {
    id: 'new',
    title: 'Новое с S26/27',
    special: 'NEW',
    note: 'До S26/27 этого не отмечали: в привычной системе и в старых сезонах автоголов, пенальти и травм нет.',
    rows: [
      actionRow(
        'own-goal',
        'Гол в свои ворота',
        playerGamePoints({ goalsByOwn: 1 }, 0),
        'Автогол после удара ногой: 1 в счёт соперника, автору минус очко. Последний коснувшийся из атакующих и пасующие получают очки как за передачу.',
      ),
      actionRow(
        'own-goal-head',
        'Гол в свои ворота после удара головой',
        playerGamePoints({ goalsByOwn: 1 }, 0, { own: 1 }),
        'Весит вдвое: 2 в счёт соперника, каждому участнику атаки +2.',
      ),
      actionRow(
        'goal-penalty',
        'Пенальти',
        playerGamePoints({ goalsByPenalty: 1 }, 0),
        'Весит как гол ногой, отмечается отдельно. Тот, на ком нарушили, и пасующие получают очки как за передачу; пробил сам — только как автор.',
      ),
      actionRow(
        'goal-penalty-head',
        'Пенальти за нарушение при игре головой',
        playerGamePoints({ goalsByPenalty: 1 }, 0, { penalties: 1 }),
        'Весит вдвое, как гол головой: 2 в счёт, каждому участнику атаки +2.',
      ),
      {
        id: 'injury',
        action: 'Травмирован',
        win: null,
        draw: null,
        loss: null,
        span: 'Тайм с травмой не даёт бонуса и результата.',
        points: 'только доигранные таймы',
        plusMinus: 'без тайма травмы',
        lr: '±0,5 за доигранный тайм',
        description:
          'Голы и передачи до травмы засчитываются. Случаи — в блоке «Смена позиции и травмы».',
      },
    ],
  };
}

function positionalGroups(): ScoringGroup[] {
  const draw = POSITIONAL_DRAW_POINTS;
  const positions: ScoringRow[] = [GK, DEF, MID, FWD].map(role => ({
    id: `pos-${role}`,
    action: ROLE_NAME[role],
    role,
    win: ROLE_BONUS[role],
    draw,
    loss: -ROLE_BONUS[role],
    points: 'бонус + голы и передачи',
    plusMinus: MATCH_PM,
    lr: MATCH_LR,
    description:
      role === GK
        ? 'Шансов забить мало: результат — главное.'
        : role === DEF
          ? 'Защищает результат, забивает редко.'
          : role === MID
            ? 'И атакует, и защищается.'
            : 'Очки приносят голы и передачи.',
  }));
  return [
    {
      id: 'half',
      title: 'Очки за один тайм · с S26/27',
      note: 'Все числа здесь — за ОДИН тайм: половина бонуса роли. Из таймов складывается всё остальное: весь матч одной ролью — два таких тайма (блок ниже).',
      rows: [GK, DEF, MID, FWD].map((role): ScoringRow => ({
        id: `half-${role}`,
        action: ROLE_NAME[role],
        role,
        win: halfBonus(role, 'won'),
        draw: halfBonus(role, 'draw'),
        loss: halfBonus(role, 'lost'),
        points: 'бонус тайма + голы и передачи',
        plusMinus: 'счёт тайма',
        lr: '+0,5 / 0 / −0,5',
        description: `Половина от ±${ROLE_BONUS[role]} за матч.`,
      })),
    },
    {
      id: 'positions',
      title: 'Весь матч одной ролью · два тайма',
      note: `Ничья даёт ${signed(draw)} каждому, кто играл, при любой роли: так пришедшие отличаются от не пришедших. Новая система есть только с S26/27 (S10.127).`,
      rows: positions,
    },
    {
      id: 'states',
      title: 'Смена позиции и травмы · с S26/27',
      note: 'Сменил позицию: результат — матча, роль — своя в каждом тайме. Травма: доигранный тайм — по счёту этого тайма. Числа таймов — из блока «Очки за один тайм».',
      rows: [
        {
          id: 'change-position',
          action: 'Сменил позицию в перерыве',
          win: null,
          draw: null,
          loss: null,
          formula: {
            terms: [
              { half: '1-й тайм', rule: 'роль 1 · результат матча' },
              { half: '2-й тайм', rule: 'роль 2 · результат матча' },
            ],
            examples: [
              example(
                'Защитник → нападающий, победа',
                ['защитник · победа', halfBonus(DEF, 'won')],
                ['нападающий · победа', halfBonus(FWD, 'won')],
              ),
              example(
                'Защитник → нападающий, ничья',
                ['защитник · ничья', halfBonus(DEF, 'draw')],
                ['нападающий · ничья', halfBonus(FWD, 'draw')],
              ),
              example(
                'Защитник → нападающий, поражение',
                ['защитник · поражение', halfBonus(DEF, 'lost')],
                ['нападающий · поражение', halfBonus(FWD, 'lost')],
              ),
            ],
          },
          points: 'два тайма',
          plusMinus: MATCH_PM,
          lr: MATCH_LR,
          description: 'Каждый тайм считается своей ролью.',
        },
        {
          id: 'injured-2',
          action: 'Травма во 2-м тайме',
          win: null,
          draw: null,
          loss: null,
          span: 'Засчитан только 1-й тайм: его роль, счёт этого тайма.',
          points: 'только 1-й тайм',
          plusMinus: 'только 1-й тайм',
          lr: '+0,5 / 0 / −0,5',
          description:
            'Тайм с травмой не даёт ничего, кроме голов и передач, сделанных до неё.',
        },
        {
          id: 'injured-break',
          action: 'Травма в перерыве',
          win: null,
          draw: null,
          loss: null,
          span: 'Засчитан только 1-й тайм: его роль, счёт этого тайма.',
          points: 'только 1-й тайм',
          plusMinus: 'только 1-й тайм',
          lr: '+0,5 / 0 / −0,5',
          description: '1-й тайм доигран, 2-й не начат.',
        },
        {
          id: 'injured-1',
          action: 'Травма в 1-м тайме',
          win: 0,
          draw: 0,
          loss: 0,
          points: 'только действия',
          plusMinus: '0',
          lr: '0',
          description:
            'Тайм не доигран, 2-го нет. Голы и передачи до травмы засчитываются.',
        },
        {
          id: 'absent',
          action: 'Не пришёл',
          win: null,
          draw: null,
          loss: null,
          points: '0',
          plusMinus: '—',
          lr: '—',
          description: 'Ничего: в том числе за ничью.',
        },
      ],
    },
    {
      id: 'switched',
      title: 'Переходящий игрок · игрок-трансфер',
      special: 'Особый случай',
      note: 'В перерыве перешёл в другую команду. Правила индивидуальные, не как у тех, кто оба тайма в одной команде: результат берётся не матча, а каждого тайма — для команды, за которую он в нём играл. ± и баланс — тоже по таймам. Таймы были всегда: так во всех сезонах; в старых матчах, где таймы не внесены, — 0.',
      rows: [
        {
          id: 'switched',
          action: 'Переходящий игрок',
          win: null,
          draw: null,
          loss: null,
          formula: {
            terms: [
              { half: '1-й тайм', rule: 'роль 1 · счёт 1-го тайма' },
              { half: '2-й тайм', rule: 'роль 2 · счёт 2-го тайма' },
            ],
            examples: [
              example(
                'H-10 · выиграл оба тайма',
                ['Red · защитник · 2:0', halfBonus(DEF, 'won')],
                ['Blue · полузащитник · 1:0', halfBonus(MID, 'won')],
              ),
              example(
                'Выиграл 1-й, проиграл 2-й',
                ['защитник · победа', halfBonus(DEF, 'won')],
                ['полузащитник · поражение', halfBonus(MID, 'lost')],
              ),
              example(
                'Ничья в 1-м, проиграл 2-й',
                ['защитник · ничья', halfBonus(DEF, 'draw')],
                ['полузащитник · поражение', halfBonus(MID, 'lost')],
              ),
            ],
          },
          points: 'по счёту тайма',
          plusMinus: 'каждый тайм за свою команду',
          lr: '±0,5 за тайм',
          description:
            'Счёт матча для него не важен: важен счёт каждого тайма.',
        },
      ],
    },
  ];
}

/** A worked example: the total is the sum of the halves. */
function example(
  label: string,
  [firstText, firstValue]: [string, number],
  [secondText, secondValue]: [string, number],
): FormulaExample {
  return {
    label,
    first: { text: firstText, value: firstValue },
    second: { text: secondText, value: secondValue },
    total: firstValue + secondValue,
  };
}

function ancientGroups(): ScoringGroup[] {
  return [
    {
      id: 'result',
      title: 'Результат матча',
      note: 'В привычной системе результат не даёт очков: он идёт в ± и в баланс. Таймы ничего не меняют — всё по всему матчу, как раньше.',
      rows: [
        {
          id: 'any-position',
          action: 'Любая позиция, весь матч',
          win: 0,
          draw: 0,
          loss: 0,
          points: 'только действия',
          plusMinus: MATCH_PM,
          lr: MATCH_LR,
          description: 'Защитникам и вратарям почти не даёт очков.',
        },
        {
          id: 'one-half',
          action: 'Смена позиции, один тайм',
          win: 0,
          draw: 0,
          loss: 0,
          points: 'только действия',
          plusMinus: MATCH_PM,
          lr: MATCH_LR,
          description:
            'Таймы не учитываются: как будто сыграл весь матч. Травм в привычной системе нет.',
        },
        {
          id: 'switched',
          action: 'Переходящий игрок (игрок-трансфер)',
          win: 0,
          draw: 0,
          loss: 0,
          points: 'только действия',
          plusMinus: 'сумма по таймам',
          lr: '±0,5 за тайм',
          description:
            'Каждый тайм — за свою команду: 2:3 в 1-м тайме за А и 4:3 против Б во 2-м дают −1 − 1 = −2. Таймы не внесены (старые матчи) — 0.',
        },
        {
          id: 'absent',
          action: 'Не пришёл',
          win: null,
          draw: null,
          loss: null,
          points: '0',
          plusMinus: '—',
          lr: '—',
          description: 'Ничего.',
        },
      ],
    },
  ];
}

/** The whole table of the chosen system: each system alone, nothing shared. */
export function scoringTable(system: ScoringSystem): ScoringGroup[] {
  return system === 'Positional'
    ? [positionalNew(), ...positionalGroups(), positionalActions()]
    : [...ancientGroups(), ancientActions()];
}
