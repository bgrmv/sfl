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
import { scoringExamples } from '../model/scoring-examples';
import { scoringTable, signed } from '../model/scoring-table';

export { signed } from '../model/scoring-table';

/** Table «Как считается сейчас в коде» of docs/specs/halves.md (M-01…M-09). */
export const KNOWN_ISSUES: {
  id: string;
  mark: RuleMarkKind;
  metric: string;
  now: string;
  why: string;
}[] = [
  {
    id: 'M-01',
    mark: 'note',
    metric: 'Передача перед голом головой',
    now: '+2, только если внесён порядок голов; без него +1.',
    why: 'В старых матчах без порядка голов такие передачи недосчитаны на 1 очко.',
  },
  {
    id: 'M-02',
    mark: 'warning',
    metric: 'Ничья в новой системе',
    now: 'Код даёт за ничью 0.',
    why: 'Правило — +0,5 каждому сыгравшему во всех матчах: пока код не исправлен, рейтинги новой системы занижены.',
  },
  {
    id: 'M-03',
    mark: 'warning',
    metric: 'Бонус без позиции',
    now: 'Строка без роли молча получает бонус 0.',
    why: 'В старых матчах без позиций победа и поражение не влияют на очки игрока.',
  },
  {
    id: 'M-04',
    mark: 'question',
    metric: 'Плюс-минус двойного игрока',
    now: 'Разница счёта первого драфта, за какую бы команду он ни играл.',
    why: 'Число зависит от того, какая команда выбирала первой. Ничья это скрывает, победа или поражение — нет.',
  },
  {
    id: 'M-05',
    mark: 'warning',
    metric: '± и W−L в двух системах',
    now: 'В обе системы пишется одно и то же число.',
    why: 'С S26/27 системы считают их по-разному, а получат одно число (S10.110).',
  },
  {
    id: 'M-06',
    mark: 'note',
    metric: 'Плюс-минус и время на поле',
    now: 'По всему матчу, таймы пока не учитываются.',
    why: 'Травмированный получает голы, забитые без него, пока не появятся таймы (только новая система).',
  },
  {
    id: 'M-07',
    mark: 'note',
    metric: 'W−L (баланс побед, бывший LR)',
    now: '+1 / 0 / −1 по результату команды; двойному — 0.',
    why: 'Прежнее название LR (last result) путало: это сумма, а не последний результат. В разделе Rules уже W−L, на остальных страницах — после S10.109.',
  },
  {
    id: 'M-08',
    mark: 'question',
    metric: 'Победы, ничьи и поражения двойного игрока',
    now: 'Матч считается сыгранным, но не попадает ни в победы, ни в ничьи, ни в поражения.',
    why: 'Доля побед двойного игрока занижена; победы + ничьи + поражения ≠ числу матчей.',
  },
  {
    id: 'M-09',
    mark: 'note',
    metric: 'Первый и победный гол',
    now: 'Считаются, очков не дают.',
    why: 'Очки за них заблокированы до отдельного решения (S10.97).',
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
).map(g => ({ ...g, items: KNOWN_ISSUES.filter(i => i.mark === g.kind) }));

/** DUMMY (FF_SCORING_PAGE): texts mirror GLOSSARY.md and docs/specs/halves.md; numbers come from @sfl/domain. */
@Component({
  selector: 'sfl-scoring-page',
  imports: [RouterLink, RulesTabsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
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
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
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
      *sflFeature="'FF_SCORING_PAGE'"
    >
      <sfl-rules-tabs />
      <sfl-page-head
        title="Как начисляются очки"
        lead="Две системы счёта живут рядом и считаются по одним и тем же матчам. В рейтинги идут только опубликованные матчи."
      >
        <a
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
            и W−L.
          }
          Выбор общий с шапкой сайта.
        </span>
      </div>

      <sfl-card
        flag="FF_SCORING_PAGE"
        title="Как считается сейчас · известные проблемы"
        data-testid="known-issues"
      >
        <p class="k-small k-muted">
          Каждое число на сайте — честно, как его сейчас считает код. Проблемы
          собраны по меткам: сначала то, что ждёт решения.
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
                        <div>{{ i.metric }}</div>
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
        flag="FF_SCORING_PAGE"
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
              Результат в очки не идёт: только в ± и W−L.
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
            баланс побед (бывший LR)
          </span>
        </p>
        <p class="k-small k-muted">
          Очки — то, что идёт в рейтинг. ± — разница счёта, W−L — победы минус
          поражения (+1 победа, 0 ничья, −1 поражение); это отдельные
          показатели, не очки.
          @if (isPositional()) {
            До S26/27 таймов нет: позиция даёт полный бонус за матч.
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
        flag="FF_SCORING_PAGE"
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
        @if (isPositional()) {
          <sfl-rule-note
            kind="warning"
            code="M-05"
          >
            Плюс-минус и W−L сейчас одно число на обе системы; правилам таймов
            новой системы нужны раздельные (S10.110).
          </sfl-rule-note>
        }
      </sfl-card>
    </div>
  `,
})
export class ScoringPageComponent {
  private readonly store = inject(RatingSystemStore);
  protected readonly system = this.store.system;
  protected readonly systems = RATING_SYSTEMS;
  protected readonly isPositional = computed(
    () => this.system() === 'Positional',
  );
  protected readonly table = computed(() => scoringTable(this.system()));
  protected readonly examples = computed(() => scoringExamples(this.system()));
  protected readonly issueGroups = ISSUE_GROUPS;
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
