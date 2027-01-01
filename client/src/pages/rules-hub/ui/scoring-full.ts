import { UPSET_GAP, UPSET_MAX_EXPECTED } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  RATING_SYSTEMS,
  RatingSystemStore,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { RulesTabsComponent } from './rules-tabs';
import { KIT, type RuleMarkKind } from '@shared/ui/kit';
import { forecastExample } from '../model/forecast-example';
import { scoringExamples } from '../model/scoring-examples';
import { scoringTable, signed } from '../model/scoring-table';

export { signed } from '../model/scoring-table';

/** Table «Как считается сейчас в коде» of docs/specs/halves.md (M-01…M-11). */
export const KNOWN_ISSUES: {
  id: string;
  mark: RuleMarkKind;
  /** Which rating system it is about: the answer may differ for each (owner 2026-12-21). */
  system: 'ANCIENT' | 'POSITIONAL' | 'обе';
  /** The questions to the owner, one per system (docs/specs/halves.md, «Открытые вопросы»). */
  questions?: string[];
  metric: string;
  now: string;
  why: string;
}[] = [
  {
    id: 'M-01',
    mark: 'note',
    system: 'обе',
    metric: 'Передача перед голом головой',
    now: '+2, только если внесён порядок голов; без него +1.',
    why: 'В старых матчах без порядка голов такие передачи недосчитаны на 1 очко.',
  },
  {
    id: 'M-02',
    mark: 'note',
    system: 'POSITIONAL',
    metric: 'Ничья в новой системе',
    now: '+0,25 за каждый сыгранный тайм (S10.107); новая система есть только с S26/27 (S10.127).',
    why: 'В прошлых сезонах новой системы нет: их ничьи считаются только по привычной.',
  },
  {
    id: 'M-03',
    mark: 'warning',
    system: 'POSITIONAL',
    metric: 'Бонус без позиции',
    now: 'Строка без роли молча получает бонус 0.',
    why: 'С S26/27 матч без роли не публикуется; до S26/27 новой системы нет (S10.127).',
  },
  {
    id: 'M-04',
    mark: 'note',
    system: 'обе',
    metric: 'Плюс-минус и баланс переходящего игрока',
    now: 'Сумма по таймам: каждый тайм — за команду, где он в нём играл, во всех сезонах (решение владельца 21.12.2026, S10.114). Таймы не внесены — 0.',
    why: 'Таймы были всегда: переходящий без таймов не публикуется, пока их не внесут (S10.118). В уже опубликованных старых матчах у него 0, а не число первого драфта, как было раньше.',
  },
  {
    id: 'M-05',
    mark: 'note',
    system: 'обе',
    metric: '± и баланс в двух системах',
    now: 'Каждая система хранит свои ± и баланс за матч (исправлено в S10.110).',
    why: 'До S26/27 новой системы нет (S10.127); с S26/27 она считает их по таймам.',
  },
  {
    id: 'M-06',
    mark: 'note',
    system: 'обе',
    metric: 'Плюс-минус и время на поле',
    now: 'В старой системе — по всему матчу; в новой с S26/27 — только по доигранным таймам (S10.104).',
    why: 'В старой системе травмированный по-прежнему получает голы, забитые без него: так решено, таймы её не меняют.',
  },
  {
    id: 'M-07',
    mark: 'note',
    system: 'обе',
    metric: 'Баланс (бывший LR)',
    now: '+1 / 0 / −1 по результату команды; переходящему и в новой системе травмированному — ±0,5 за тайм.',
    why: 'Прежнее название LR (last result) путало: это сумма, а не последний результат. В разделе Rules уже «Баланс», на остальных страницах — после S10.109.',
  },
  {
    id: 'M-08',
    mark: 'note',
    system: 'обе',
    metric: 'Исход переходящего игрока',
    now: 'По знаку баланса его таймов в обеих системах: больше выигранных таймов — W, поровну — D, меньше — L (решение QP-02, S10.116).',
    why: 'Исход всегда совпадает с балансом. Таймы не внесены (старый опубликованный матч) — исход неизвестен, в W, D и L матч не идёт.',
  },
  {
    id: 'M-09',
    mark: 'note',
    system: 'обе',
    metric: 'Первый и победный гол',
    now: 'Считаются, очков не дают.',
    why: 'Очки за них заблокированы до отдельного решения (S10.97).',
  },
  {
    id: 'M-10',
    mark: 'note',
    system: 'обе',
    metric: 'Исходы сезона, форма, серии, счёт капитана',
    now: 'У каждой системы свои (решение QP-02, S10.116): переключатель системы меняет и их.',
    why: 'Травмированный в 1-м тайме проигранного матча: в ANCIENT — L, в POSITIONAL — «Травма» (он был на матче, но победил ли — сказать нельзя). Матч в любом случае идёт в число сыгранных.',
  },
  {
    id: 'M-11',
    mark: 'note',
    system: 'POSITIONAL',
    metric: 'Матч S26/27 без порядка голов',
    now: 'Не публикуется: порядок голов обязателен (P-09, S10.114). В черновике тайм без счёта даёт 0 и не угадывается.',
    why: 'Из порядка голов и черты Half-time получается счёт каждого тайма: от него зависят ± и всё у переходящего игрока.',
  },
];

/** The answers of the owner for each system (docs/specs/halves.md, «Решения по системам»). */
export const SYSTEM_DECISIONS: {
  id: string;
  system: 'ANCIENT' | 'POSITIONAL' | 'обе';
  question: string;
  decision: string;
}[] = [
  {
    id: 'QA-01',
    system: 'ANCIENT',
    question: '± переходящего игрока',
    decision:
      'Сумма по таймам за свою команду: 2:3 за А, затем 4:3 против Б — −1 − 1 = −2.',
  },
  {
    id: 'QA-02',
    system: 'ANCIENT',
    question: 'Победа, ничья, поражение',
    decision: 'Бонуса нет: очки — только голы и передачи.',
  },
  {
    id: 'QA-03',
    system: 'ANCIENT',
    question: 'Сменил команду в перерыве',
    decision: 'Это переходящий игрок (игрок-трансфер), не «двойной».',
  },
  {
    id: 'QP-01',
    system: 'POSITIONAL',
    question: '± переходящего игрока',
    decision: 'Как в ANCIENT: по таймам, а не за матч; бонус тоже по таймам.',
  },
  {
    id: 'QP-03',
    system: 'POSITIONAL',
    question: 'Порядок голов с S26/27',
    decision: 'Обязателен: без него матч не публикуется (P-09, S10.114).',
  },
  {
    id: 'QP-02',
    system: 'обе',
    question: 'Исход матча: W, D, L или Травма',
    decision:
      'У каждой системы свой. ANCIENT — по матчу своей команды. POSITIONAL — по доигранным таймам, без доигранного тайма — «Травма». Переходящему в обеих — по знаку баланса таймов.',
  },
  {
    id: '—',
    system: 'обе',
    question: 'Переходящий до S26/27',
    decision:
      'Таймы были всегда: правило одно; матч с переходящим публикуется, только когда таймы внесены (S10.118).',
  },
  {
    id: '—',
    system: 'обе',
    question: 'Капитан — переходящий игрок?',
    decision:
      'Нельзя: код не сохраняет такой матч ни в одном сезоне (S10.117).',
  },
];

/** The decision QP-02 (owner 2026-12-21): the outcome of a game for a player, case by case. */
export const OUTCOME_CASES: {
  id: string;
  case: string;
  example: string;
  ancient: string;
  positional: string;
}[] = [
  {
    id: 'К-1',
    case: 'Весь матч за Red, Red выиграла 3:1',
    example: 'H-01',
    ancient: 'W',
    positional: 'W',
  },
  {
    id: 'К-2',
    case: 'Травма в 1-м тайме, Red проиграла 1:2',
    example: 'H-07',
    ancient: 'L',
    positional: 'Травма',
  },
  {
    id: 'К-3',
    case: 'Травма во 2-м тайме, Red выиграла 3:1',
    example: 'H-06',
    ancient: 'W',
    positional: 'W',
  },
  {
    id: 'К-4',
    case: 'Травма в перерыве, свой 1-й тайм выиграл, матч 1:1',
    example: 'H-08',
    ancient: 'D',
    positional: 'W',
  },
  {
    id: 'К-5',
    case: 'Переходящий выиграл оба тайма, матч Red 2:1',
    example: 'H-10',
    ancient: 'W',
    positional: 'W',
  },
  {
    id: 'К-6',
    case: 'Переходящий проиграл оба тайма',
    example: 'H-16',
    ancient: 'L',
    positional: 'L',
  },
  {
    id: 'К-7',
    case: 'Переходящий: 1-й тайм проиграл, 2-й вничью',
    example: 'H-11',
    ancient: 'L',
    positional: 'L',
  },
  {
    id: 'К-8',
    case: 'Переходящий: 1-й тайм выиграл, 2-й проиграл',
    example: '—',
    ancient: 'D',
    positional: 'D',
  },
  {
    id: 'К-9',
    case: 'Переходящий, таймы не внесены',
    example: 'H-17',
    ancient: 'не публикуется',
    positional: 'не публикуется',
  },
];

/** The known issues by mark: what waits for the owner first, then the breaches, then the notes. */
export const ISSUE_GROUPS = (
  [
    {
      kind: 'question',
      title: 'Ждёт решения',
      lead: 'Правила нет или оно спорное: число на сайте может поменяться.',
    },
    {
      kind: 'warning',
      title: 'Код расходится с правилом',
      lead: 'Правило принято, код его ещё не выполняет: число на сайте неверное.',
    },
    {
      kind: 'note',
      title: 'Особенности',
      lead: 'Так задумано или так сложилось: число верное, но его надо понимать.',
    },
  ] satisfies { kind: RuleMarkKind; title: string; lead: string }[]
)
  .map(g => ({ ...g, items: KNOWN_ISSUES.filter(i => i.mark === g.kind) }))
  .filter(g => g.items.length);

/**
 * The page as it was before S10.196, shown while FF_PUBLIC_SCORING_SHORT is off.
 * Texts mirror GLOSSARY.md and docs/specs/halves.md; numbers come from @sfl/domain.
 */
@Component({
  selector: 'sfl-scoring-full',
  imports: [RouterLink, RulesTabsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .issue-system {
      margin-left: 6px;
      padding: 0 6px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      font-size: var(--sfl-fs-xs);
      font-weight: 400;
    }
    .qp-options {
      margin: 8px 0 0;
      padding-left: 16px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .issue-questions {
      margin: 4px 0 0;
      padding-left: 16px;
      font-weight: 400;
    }

    .switch {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
    /* One block a group: a band, a plate, a table; the columns line up across groups */
    .group {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .group + .group {
      margin-top: 16px;
    }
    /* Rules of its own: the whole block framed apart */
    .group.special {
      padding: var(--sfl-pad-card);
      border: 2px dashed var(--sfl-accent);
      border-radius: var(--sfl-radius);
    }
    .special-tag {
      display: inline-block;
      margin-right: 10px;
      padding: 2px 8px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font-size: var(--sfl-fs-xs);
      vertical-align: middle;
    }
    .group-title {
      margin: 0;
      padding: 8px 12px;
      border-left: 4px solid var(--sfl-accent);
      background: var(--sfl-surface-2);
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h3);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    /* Fixed widths: the result and metric columns never squeeze their headers */
    .rules {
      table-layout: fixed;
      min-width: 900px;
    }
    .rules col.c-action {
      width: 190px;
    }
    .rules col.c-res {
      width: 64px;
    }
    .rules col.c-points,
    .rules col.c-pm,
    .rules col.c-lr {
      width: 110px;
    }
    .rules th,
    .rules td {
      white-space: normal;
    }
    /* One header row: same size, same letter-spacing, one baseline */
    .rules thead th {
      vertical-align: bottom;
      white-space: nowrap;
      letter-spacing: 0.04em;
    }
    /* A text over the three result cells: wraps, smaller than the numbers */
    /* A formula: its own row under the row, the whole width, two halves and a sum */
    .rules .formula-row > td {
      padding: 4px 12px 14px;
      background: var(--sfl-surface-2);
      white-space: normal;
    }
    .formula {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      margin-bottom: 10px;
      font-weight: 700;
      font-size: var(--sfl-fs-sm);
    }
    .f-term {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 10px;
      border: 1.5px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
    }
    .f-half {
      color: var(--sfl-accent);
      font-family: var(--sfl-font-head);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .f-op {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-h3);
    }
    .f-examples {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--sfl-fs-sm);
    }
    .f-examples th,
    .f-examples td {
      padding: 5px 8px;
      border-top: 1px solid var(--sfl-border);
      text-align: left;
      font-weight: 600;
      text-transform: none;
      letter-spacing: 0;
    }
    .f-examples thead th {
      border-top: 0;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .f-examples .num {
      width: 64px;
      text-align: right;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .f-examples .total {
      border-left: 2px solid var(--sfl-accent);
    }
    .rules td.res.span {
      text-align: left;
      font-family: var(--sfl-font-body);
      font-weight: 600;
      font-size: var(--sfl-fs-sm);
      line-height: 1.4;
      white-space: normal;
      color: var(--sfl-text);
    }
    /* The result block: tinted, framed */
    .rules .res {
      text-align: center;
      background: color-mix(in srgb, var(--sfl-accent) 7%, transparent);
    }
    .rules thead .res {
      color: var(--sfl-text);
    }
    .rules .res-first {
      border-left: 2px solid var(--sfl-accent);
    }
    .rules .res-last {
      border-right: 2px solid var(--sfl-accent);
    }
    .rules td.res {
      font-weight: 800;
      font-size: var(--sfl-fs-sm);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .points-formula {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      margin: 0;
      padding: 10px 12px;
      border-left: 4px solid var(--sfl-accent);
      background: var(--sfl-surface-2);
      font-weight: 700;
    }
    .points-formula .term {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 16px;
      margin: 0;
      color: var(--sfl-muted);
    }
    .legend > span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    /* Text columns to the left, header and body alike; W, D, L centred */
    .rules th,
    .rules td {
      text-align: left;
    }
    .rules .res,
    .rules thead .res {
      text-align: center;
    }
    .rules .metric {
      font-weight: 600;
    }
    .rules .action {
      font-weight: 700;
      text-transform: none;
      letter-spacing: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-text);
    }
    /* A role row fits one line: badge and name */
    .rules .action.has-role {
      white-space: nowrap;
    }
    .rules .action sfl-rule-mark {
      margin-left: 6px;
    }
    .rules .desc {
      color: var(--sfl-muted);
    }
    /* Green gains, red losses: the colour of the W and L tiles */
    .pos {
      color: var(--sfl-pos);
    }
    .neg {
      color: var(--sfl-neg);
    }
    .zero {
      color: var(--sfl-muted);
    }
    .cases {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .case {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .ex-group + .ex-group {
      margin-top: var(--sfl-gap-lg);
    }
    .forecast-steps {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: var(--sfl-gap) 0;
      padding-left: 20px;
    }
    .strength-in-stats sfl-icon {
      vertical-align: middle;
    }
    .forecast-example {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: var(--sfl-gap-lg);
    }
    .forecast-example table {
      width: 100%;
      border-collapse: collapse;
    }
    .forecast-example th,
    .forecast-example td {
      padding: 4px 6px;
      border-top: 1px solid var(--sfl-border);
      text-align: left;
    }
    .ex-group .cases {
      margin-top: 10px;
    }
    .case-metrics {
      display: flex;
      gap: 16px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .case-metrics > span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .case h4 {
      margin: 0;
      font-size: var(--sfl-fs-body);
    }
    .case h3 {
      margin: 0;
      font-size: var(--sfl-fs-body);
    }
    .case-id {
      font-family: var(--sfl-font-head);
      color: var(--sfl-accent);
      letter-spacing: 0.06em;
    }
    .case dl {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 12px;
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    .issue-group + .issue-group {
      margin-top: var(--sfl-gap-lg);
    }
    .issue-title {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h3);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .issue-count {
      color: var(--sfl-muted);
      font-family: var(--sfl-font-body);
      font-size: var(--sfl-fs-sm);
    }
    .issue-lead {
      margin: 4px 0 8px;
    }
    .issues {
      table-layout: fixed;
      min-width: 640px;
    }
    .issues col.c-metric {
      width: 28%;
    }
    .issues col.c-now {
      width: 32%;
    }
    .issues th,
    .issues td {
      white-space: normal;
      text-align: left;
      vertical-align: top;
    }
    .issues tbody th {
      font-size: var(--sfl-fs-sm);
      font-weight: 700;
      text-transform: none;
      letter-spacing: 0;
      color: var(--sfl-text);
    }
    .case dd {
      margin: 0;
      text-align: right;
      font-weight: 700;
    }
    .case-total {
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid var(--sfl-border);
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .case-total strong {
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h2);
    }
  `,
  template: `
    <div
      class="k-page"
      lang="ru"
      *sflFeature="'FF_PUBLIC_SCORING_PAGE'"
    >
      <sfl-rules-tabs />
      <sfl-page-head
        title="Как начисляются очки"
        lead="Две системы счёта живут рядом и считаются по одним и тем же матчам. В рейтинги идут только опубликованные матчи."
      >
        <a
          *sflPage="'/compare/systems'"
          sflBtn
          variant="ghost"
          routerLink="/compare/systems"
        >
          Сравнить системы
        </a>
      </sfl-page-head>

      <div class="switch">
        <sfl-segmented
          label="Система счёта"
          data-testid="system-switch"
          [options]="systems"
          [value]="system()"
          (changed)="choose($event)"
        />
        <span class="k-small k-muted">
          @if (isPositional()) {
            Новая система: те же действия плюс бонус за результат по позиции.
          } @else {
            Привычная система: очки — только голы и передачи; результат идёт в ±
            и баланс.
          }
          Две системы есть только с сезона S26/27: прошлые сезоны считаются
          только по привычной, и в их таблицах переключателя нет.
        </span>
      </div>

      <sfl-card
        flag="FF_PUBLIC_SCORING_PAGE"
        title="Исход матча · решено 21.12.2026 (QP-02)"
        data-testid="qp-02"
      >
        <sfl-rule-note
          kind="note"
          code="QP-02"
        >
          Исход — что матч значит для игрока: W, D, L или «Травма». Каждый матч
          идёт в число сыгранных; исход у каждой системы свой, и переключатель
          системы меняет его.
        </sfl-rule-note>
        <ul class="k-small qp-options">
          <li>
            <b>ANCIENT</b>
            — исход по матчу своей команды; травма ничего не меняет.
            Переходящему — по знаку баланса его таймов.
          </li>
          <li>
            <b>POSITIONAL</b>
            — весь матч за одну команду — исход матча. Травмированному и
            переходящему — по доигранным таймам: знак баланса. Ни одного
            доигранного тайма — «Травма».
          </li>
          <li>
            <b>Капитан</b>
            не может быть переходящим игроком.
          </li>
        </ul>
        <div class="k-scroll">
          <table
            class="k-table qp-matrix"
            data-qp-matrix
          >
            <caption class="k-visually-hidden">Исход матча по случаям</caption>
            <thead>
              <tr>
                <th scope="col">Случай</th>
                <th scope="col">Пример</th>
                <th scope="col">ANCIENT</th>
                <th scope="col">POSITIONAL</th>
              </tr>
            </thead>
            <tbody>
              @for (r of outcomeCases; track r.id) {
                <tr [attr.data-qp-case]="r.id">
                  <th scope="row">
                    <span class="case-id">{{ r.id }}</span>
                    {{ r.case }}
                  </th>
                  <td class="k-small k-muted">{{ r.example }}</td>
                  <td class="k-small">{{ r.ancient }}</td>
                  <td class="k-small">{{ r.positional }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="k-small k-muted">
          Из исходов строятся исходы сезона («7 W · 2 D · 1 L · 1 травма», Win
          %), форма (последние 5 исходов), серии и счёт капитана.
        </p>
      </sfl-card>

      <sfl-card
        flag="FF_PUBLIC_SCORING_PAGE"
        title="Как считается сейчас · известные проблемы"
        data-testid="known-issues"
      >
        <section
          class="issue-group"
          data-decisions
          aria-labelledby="decisions-h"
        >
          <h3
            class="issue-title"
            id="decisions-h"
          >
            Решено 21.12.2026
          </h3>
          <div class="k-scroll">
            <table class="k-table issues">
              <caption class="k-visually-hidden">
                Решения владельца по системам
              </caption>
              <thead>
                <tr>
                  <th scope="col">Вопрос</th>
                  <th scope="col">Решение</th>
                </tr>
              </thead>
              <tbody>
                @for (d of decisions; track d.id + d.question) {
                  <tr [attr.data-decision]="d.id">
                    <th scope="row">
                      <span class="case-id">{{ d.id }}</span>
                      <span class="issue-system">
                        {{ d.system === 'обе' ? 'обе системы' : d.system }}
                      </span>
                      <div>{{ d.question }}</div>
                    </th>
                    <td class="k-small">{{ d.decision }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
        <p class="k-small k-muted">
          Каждое число на сайте — честно, как его сейчас считает код. Проблемы
          собраны по меткам: сначала расхождения с правилом.
        </p>
        @for (grp of issueGroups; track grp.kind) {
          <section
            class="issue-group"
            [attr.data-issue-group]="grp.kind"
            [attr.aria-labelledby]="'issues-' + grp.kind"
          >
            <h3
              class="issue-title"
              [id]="'issues-' + grp.kind"
            >
              <sfl-rule-mark [kind]="grp.kind" />
              {{ grp.title }}
              <span class="issue-count">{{ grp.items.length }}</span>
            </h3>
            <p class="k-small k-muted issue-lead">{{ grp.lead }}</p>
            <div class="k-scroll">
              <table class="k-table issues">
                <caption class="k-visually-hidden">
                  {{ grp.title }}
                </caption>
                <colgroup>
                  <col class="c-metric" />
                  <col class="c-now" />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Показатель</th>
                    <th scope="col">Сейчас в коде</th>
                    <th scope="col">Чем может быть плохо</th>
                  </tr>
                </thead>
                <tbody>
                  @for (i of grp.items; track i.id) {
                    <tr [attr.data-issue]="i.id">
                      <th scope="row">
                        <span class="case-id">{{ i.id }}</span>
                        <span
                          class="issue-system"
                          data-issue-system
                        >
                          {{ i.system === 'обе' ? 'обе системы' : i.system }}
                        </span>
                        <div>{{ i.metric }}</div>
                        @if (i.questions?.length) {
                          <ul
                            class="issue-questions k-small"
                            data-issue-questions
                          >
                            @for (q of i.questions; track q) {
                              <li>????!!!!! {{ q }}</li>
                            }
                          </ul>
                        }
                      </th>
                      <td class="k-small">{{ i.now }}</td>
                      <td class="k-small k-muted">{{ i.why }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      </sfl-card>

      <sfl-card
        flag="FF_PUBLIC_SCORING_PAGE"
        title="Что сколько даёт"
        data-testid="rules"
      >
        <p
          class="points-formula"
          data-testid="points-formula"
        >
          <span class="k-eyebrow">Очки за матч</span>
          <span class="term">=</span>
          @if (isPositional()) {
            <span class="term">
              <sfl-icon
                name="position"
                [size]="18"
              />
              бонус роли
            </span>
            <span class="term">+</span>
          }
          <span class="term">
            <sfl-icon
              name="goal"
              [size]="18"
            />
            голы
          </span>
          <span class="term">+</span>
          <span class="term">
            <sfl-icon
              name="assist"
              [size]="18"
            />
            передачи
          </span>
          <span class="k-small k-muted">
            @if (isPositional()) {
              Бонус — по результату и роли (блоки ниже), голы и передачи — в
              блоке «Действия игрока».
            } @else {
              Результат в очки не идёт: только в ± и баланс.
            }
          </span>
        </p>
        <p
          class="legend k-small"
          data-testid="legend"
        >
          <span>
            <sfl-metric-tile kind="W" />
            победа
          </span>
          <span>
            <sfl-metric-tile kind="D" />
            ничья
          </span>
          <span>
            <sfl-metric-tile kind="L" />
            поражение
          </span>
          <span>
            <sfl-metric-tile kind="pm" />
            по голам
          </span>
          <span>
            <sfl-metric-tile kind="wl" />
            баланс (бывший LR)
          </span>
        </p>
        <p class="k-small k-muted">
          Очки — то, что идёт в рейтинг. Для того, кто весь матч сыграл за одну
          команду, всё из результата матча: исход (W, D, L) — знак разницы
          счёта, ± — сама разница (насколько крупно), баланс — исход числом (+1,
          0, −1). Переходящий, а в новой системе и травмированный, считаются по
          своим таймам: баланс ±0,5 за тайм. ± и баланс — отдельные показатели,
          не очки.
          @if (isPositional()) {
            Новая система есть только с S26/27: до него позиций не было, и она
            не считается.
          }
        </p>
        @for (g of table(); track g.id) {
          <section
            class="group"
            [class.special]="g.special"
            [attr.data-group]="g.id"
            [attr.aria-labelledby]="'group-' + g.id"
          >
            <h3
              class="group-title"
              [id]="'group-' + g.id"
            >
              @if (g.special) {
                <span class="special-tag">{{ g.special }}</span>
              }
              {{ g.title }}
            </h3>
            @if (g.note) {
              @if (g.mark) {
                <sfl-rule-note
                  class="group-note"
                  [kind]="g.mark.kind"
                  [code]="g.mark.code"
                >
                  {{ g.note }}
                </sfl-rule-note>
              } @else {
                <p class="group-note k-small k-muted">{{ g.note }}</p>
              }
            }
            <div class="k-scroll">
              <table class="k-table rules">
                <caption class="k-visually-hidden">
                  {{ g.title }}
                </caption>
                <colgroup>
                  <col class="c-action" />
                  <col class="c-res" />
                  <col class="c-res" />
                  <col class="c-res" />
                  <col class="c-points" />
                  <col class="c-pm" />
                  <col class="c-lr" />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Действие</th>
                    <th
                      scope="col"
                      class="res res-first"
                    >
                      <sfl-metric-tile kind="W" />
                    </th>
                    <th
                      scope="col"
                      class="res"
                    >
                      <sfl-metric-tile kind="D" />
                    </th>
                    <th
                      scope="col"
                      class="res res-last"
                    >
                      <sfl-metric-tile kind="L" />
                    </th>
                    <th scope="col">Очки</th>
                    <th scope="col">
                      <sfl-metric-tile kind="pm" />
                    </th>
                    <th scope="col">
                      <sfl-metric-tile kind="wl" />
                    </th>
                    <th scope="col">Описание</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of g.rows; track r.id) {
                    <tr [attr.data-row]="r.id">
                      <th
                        scope="row"
                        class="action"
                        [class.has-role]="r.role"
                      >
                        @if (r.role) {
                          <sfl-position-badge [role]="r.role" />
                        }
                        {{ r.action }}
                        @if (r.mark) {
                          <sfl-rule-mark [kind]="r.mark.kind" />
                        }
                      </th>
                      @if (r.span || r.formula) {
                        <td
                          colspan="3"
                          class="res res-first res-last span"
                        >
                          @if (r.formula) {
                            по формуле ↓
                          } @else {
                            {{ r.span }}
                          }
                        </td>
                      } @else {
                        <td
                          class="res res-first"
                          [class]="tone(r.win)"
                        >
                          {{ cell(r.win) }}
                        </td>
                        <td
                          class="res"
                          [class]="tone(r.draw)"
                        >
                          {{ cell(r.draw) }}
                        </td>
                        <td
                          class="res res-last"
                          [class]="tone(r.loss)"
                        >
                          {{ cell(r.loss) }}
                        </td>
                      }
                      <td class="metric k-small">{{ r.points }}</td>
                      <td class="metric k-small">{{ r.plusMinus }}</td>
                      <td class="metric k-small">{{ r.lr }}</td>
                      <td class="desc k-small">{{ r.description }}</td>
                    </tr>
                    @if (r.formula; as f) {
                      <tr
                        class="formula-row"
                        [attr.data-formula]="r.id"
                      >
                        <td colspan="8">
                          <div class="formula">
                            <span class="f-term">
                              <span class="f-half">{{ f.terms[0].half }}</span>
                              {{ f.terms[0].rule }}
                            </span>
                            <span class="f-op">+</span>
                            <span class="f-term">
                              <span class="f-half">{{ f.terms[1].half }}</span>
                              {{ f.terms[1].rule }}
                            </span>
                            <span class="f-op">=</span>
                            <span class="f-result">очки за результат</span>
                          </div>
                          <table class="f-examples">
                            <caption class="k-visually-hidden">
                              Примеры: {{ r.action }}
                            </caption>
                            <thead>
                              <tr>
                                <th scope="col">Пример</th>
                                <th scope="col">1-й тайм</th>
                                <th
                                  scope="col"
                                  class="num"
                                ></th>
                                <th scope="col">2-й тайм</th>
                                <th
                                  scope="col"
                                  class="num"
                                ></th>
                                <th
                                  scope="col"
                                  class="num"
                                >
                                  Итого
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              @for (e of f.examples; track e.label) {
                                <tr>
                                  <th scope="row">{{ e.label }}</th>
                                  <td class="k-muted">{{ e.first.text }}</td>
                                  <td
                                    class="num"
                                    [class]="tone(e.first.value)"
                                  >
                                    {{ signed(e.first.value) }}
                                  </td>
                                  <td class="k-muted">{{ e.second.text }}</td>
                                  <td
                                    class="num"
                                    [class]="tone(e.second.value)"
                                  >
                                    {{ signed(e.second.value) }}
                                  </td>
                                  <td
                                    class="num total"
                                    [class]="tone(e.total)"
                                    data-testid="formula-total"
                                  >
                                    {{ signed(e.total) }}
                                  </td>
                                </tr>
                              }
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          </section>
        }
      </sfl-card>

      <sfl-card
        flag="FF_PUBLIC_SCORING_PAGE"
        title="Примеры: проверьте сами"
        data-testid="halves"
      >
        <p class="k-small k-muted">
          Каждое правило выше — с примером. Номера H-01…H-15 совпадают со сводом
          правил: любой пример можно пересчитать на бумаге.
        </p>
        @for (cat of examples(); track cat.id) {
          <section
            class="ex-group"
            [attr.data-example-group]="cat.id"
            [attr.aria-labelledby]="'ex-' + cat.id"
          >
            <h3
              class="group-title"
              [id]="'ex-' + cat.id"
            >
              {{ cat.title }}
            </h3>
            <p class="group-note k-small k-muted">{{ cat.note }}</p>
            <ul class="cases">
              @for (c of cat.examples; track c.id + c.title) {
                <li
                  class="case"
                  [attr.data-case]="c.id"
                >
                  <h4>
                    @if (c.id.startsWith('H-')) {
                      <span class="case-id">{{ c.id }}</span>
                    }
                    {{ c.title }}
                    @if (c.mark) {
                      <sfl-rule-mark [kind]="c.mark.kind" />
                    }
                  </h4>
                  <p class="k-small k-muted">{{ c.meta }}</p>
                  <dl class="k-small">
                    @for (l of c.lines; track l.label) {
                      <dt class="k-muted">{{ l.label }}</dt>
                      <dd [class]="tone(l.value)">{{ signed(l.value) }}</dd>
                    }
                  </dl>
                  <div class="case-total">
                    <span class="k-eyebrow">Очки</span>
                    <strong data-testid="case-total">
                      {{ signed(c.points) }}
                    </strong>
                  </div>
                  <div class="case-metrics k-small">
                    <span>
                      <sfl-metric-tile kind="pm" />
                      <span data-testid="case-pm">
                        {{ signed(c.plusMinus) }}
                      </span>
                    </span>
                    <span>
                      <sfl-metric-tile kind="wl" />
                      <span data-testid="case-wl">{{ signed(c.winLoss) }}</span>
                    </span>
                  </div>
                </li>
              }
            </ul>
          </section>
        }
      </sfl-card>

      @let f = forecast();
      <sfl-card
        flag="FF_PUBLIC_SCORING_PAGE"
        title="Прогноз и реальный %"
        data-testid="forecast"
      >
        <p class="k-small">
          До матча по составам считается ожидаемый процент каждой команды, после
          матча — реальный, по очкам, которые команды набрали. Обе цифры лежат
          на одной кривой, поэтому их можно сравнивать: 50% — равенство.
          Считается по прошлому сезону и всем сыгранным матчам этого, каждый
          матч весит одинаково, отдельно в каждой системе.
        </p>
        <ol class="k-small forecast-steps">
          <li>
            <b>Экспозиция</b>
            — сколько матча отыграно: матч 1, матч с травмой 0,5 (в этом матче:
            переходящий 0,5 за каждую команду, травма в 1-м тайме 0,25, во 2-м
            0,75).
          </li>
          <li>
            <b>Сила игрока</b>
            = (очки + 5·μ) / (экспозиция + 5); μ — очки лиги на единицу
            экспозиции. Новичок равен среднему лиги.
          </li>
          <li>
            <b>Ожидаемые очки команды</b>
            = сумма «сила × доля в этом матче».
          </li>
          <li>
            <b>%</b>
            = 100 / (1 + e
            <sup>−разница / D</sup>
            ), где D = {{ f.scale }} в системе {{ system() }}: разница в D очков
            даёт 73%. Ожидаемый % — по разнице ожидаемых очков, реальный — по
            разнице набранных.
          </li>
        </ol>
        <p
          class="k-small strength-in-stats"
          data-testid="strength-in-stats"
          *sflFeature="'FF_PUBLIC_STATS_STRENGTH'"
        >
          Силу каждого игрока видно в
          <a [routerLink]="'/stats' | sflPage">STATS</a>
          , в группе «Strength»: колонка
          <sfl-icon
            name="season"
            [size]="16"
          />
          — за выбранный сезон или игры, колонка
          <sfl-icon
            name="career"
            [size]="16"
          />
          — за всю карьеру; прогноз матча берёт прошлый сезон и этот вместе.
          Сила уже «за игру», режим Per game её не делит.
        </p>
        <div class="forecast-example">
          @for (t of f.teams; track t.name; let i = $index) {
            <section [attr.data-forecast-team]="i">
              <h3 class="group-title">{{ t.name }}</h3>
              <table class="k-small">
                <caption class="k-visually-hidden">
                  Сила игроков {{ t.name }}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Игрок</th>
                    <th scope="col">Матчи · очки</th>
                    <th scope="col">Сила × доля</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of t.players; track p.name) {
                    <tr>
                      <th scope="row">{{ p.name }}</th>
                      <td class="k-num">
                        {{ p.known.games }} · {{ p.known.points }}
                      </td>
                      <td class="k-num">
                        {{ p.strength.toFixed(2) }} × {{ p.share }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
              <p class="k-small">
                Ожидаемо
                <b class="k-num">{{ t.expectedPoints.toFixed(1) }}</b>
                очка · ожидаемый
                <b data-testid="forecast-expected">{{ f.expected[i] }}%</b>
                · набрали {{ t.made }} · реальный
                <b data-testid="forecast-real">{{ f.real[i] }}%</b>
              </p>
            </section>
          }
        </div>
        <p class="k-small k-muted">
          Пример выдуман, μ = {{ f.mean }}. Прогноз сохраняется в игре при
          публикации и знает только матчи до неё. Если раньше сыгранный матч
          опубликуют или снимут, он пересчитается.
        </p>
        <p
          class="k-small"
          data-testid="upset"
        >
          <b>Неожиданная победа</b>
          — выиграла команда, которой прогноз (в системе Ancient) давал
          {{ upsetMax }}% или меньше: соперник был впереди на
          {{ upsetGap }} процентных пунктов и больше.
        </p>
      </sfl-card>
    </div>
  `,
})
export class ScoringFullComponent {
  private readonly store = inject(RatingSystemStore);
  protected readonly system = this.store.system;
  protected readonly systems = RATING_SYSTEMS;
  protected readonly isPositional = computed(
    () => this.system() === 'Positional',
  );
  protected readonly table = computed(() => scoringTable(this.system()));
  protected readonly examples = computed(() => scoringExamples(this.system()));
  protected readonly upsetGap = UPSET_GAP;
  protected readonly upsetMax = UPSET_MAX_EXPECTED;
  protected readonly forecast = computed(() => forecastExample(this.system()));
  protected readonly issueGroups = ISSUE_GROUPS;
  protected readonly decisions = SYSTEM_DECISIONS;
  protected readonly outcomeCases = OUTCOME_CASES;
  protected readonly signed = signed;

  protected choose(system: string) {
    this.store.choose(system as RatingSystemName);
  }

  protected cell(value: number | null) {
    return value === null ? '—' : signed(value);
  }

  protected tone(value: number | null) {
    return value === null || value === 0 ? 'zero' : value > 0 ? 'pos' : 'neg';
  }
}
