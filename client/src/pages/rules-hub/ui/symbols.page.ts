import { ChangeDetectionStrategy, Component } from '@angular/core';
import { KIT, METRIC_TILES } from '@shared/ui/kit';
import {
  DETAIL_SYMBOLS,
  EVENT_SYMBOLS,
  MARK_SYMBOLS,
  METRIC_ORDER,
  PEOPLE_SYMBOLS,
  ROLE_SYMBOLS,
  SIDE_SYMBOLS,
  STAT_SYMBOLS,
} from '../model/symbols';
import { RulesTabsComponent } from './rules-tabs';

/** Every icon and mark of the site in one place (FF_PUBLIC_PAGE_SYMBOLS): the symbols come from the kit. */
@Component({
  selector: 'sfl-symbols-page',
  imports: [RulesTabsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .symbols {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
      gap: 12px 24px;
      margin: 0;
    }
    .symbol {
      display: grid;
      grid-template-columns: 56px 1fr;
      gap: 4px 12px;
      align-items: start;
    }
    .symbol dt {
      grid-row: span 2;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 40px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .symbol .name {
      margin: 0;
      font-weight: 700;
      font-size: var(--sfl-fs-sm);
    }
    .symbol .meaning {
      margin: 0;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .gold {
      color: var(--sfl-gold);
    }
    .silver {
      color: var(--sfl-silver);
    }
    .bronze {
      color: var(--sfl-bronze);
    }
    .draw {
      color: var(--sfl-draw);
    }
    .accent {
      color: var(--sfl-accent);
    }
  `,
  template: `
    <div
      class="k-page"
      lang="ru"
      *sflFeature="'FF_PUBLIC_PAGE_SYMBOLS'"
    >
      <sfl-rules-tabs />
      <sfl-page-head
        title="Обозначения"
        lead="Все значки сайта в одном месте: позиции, результаты, показатели, события матча и метки правил. Наведите на значок на любой странице — название появится в подсказке."
      />

      <sfl-card
        title="Позиции"
        data-testid="symbols-roles"
      >
        <dl class="symbols">
          @for (r of roles; track r.role) {
            <div
              class="symbol"
              [attr.data-symbol]="r.role"
            >
              <dt><sfl-position-badge [role]="r.role" /></dt>
              <dd class="name">{{ r.name }}</dd>
              <dd class="meaning">{{ r.meaning }}</dd>
            </div>
          }
        </dl>
      </sfl-card>

      <sfl-card
        title="Как читать плитку позиции"
        data-testid="symbols-tile"
      >
        <p class="k-small k-muted">
          Плитка — это код позиции, как на табло. Левая клетка — роль: D
          защитник, M полузащитник, F нападающий. Правая — направление: S море,
          H опорный, C центр, A атакующий, D дюна; её цвет — сторона поля. Роль
          без направления — одна клетка с кодом роли. Море и дюна — стороны
          самого поля: после обмена воротами они не меняются.
        </p>
        <dl class="symbols">
          @for (s of sides; track s.side) {
            <div
              class="symbol"
              [attr.data-symbol]="'side-' + s.side"
            >
              <dt>
                <sfl-position-tile
                  [role]="s.role"
                  [detail]="s.detail"
                />
              </dt>
              <dd class="name">{{ s.name }}</dd>
              <dd class="meaning">{{ s.meaning }}</dd>
            </div>
          }
          <div
            class="symbol"
            data-symbol="team"
          >
            <dt>
              <sfl-position-tile
                role="FWD"
                detail="CENTER"
                team="var(--sfl-team-red)"
              />
            </dt>
            <dd class="name">Полоска слева — команда</dd>
            <dd class="meaning">
              Цвет команды матча в составах и статистике; без команды полоски
              нет.
            </dd>
          </div>
        </dl>
      </sfl-card>

      <sfl-card
        title="Направления внутри роли"
        data-testid="symbols-details"
      >
        <p class="k-small k-muted">
          Код — буква роли и буква направления. Направление не показывается без
          роли. На очки не влияет.
        </p>
        <dl class="symbols">
          @for (d of details; track d.code) {
            <div
              class="symbol"
              [attr.data-symbol]="d.code"
            >
              <dt>
                <sfl-position-badge
                  [role]="d.role"
                  [detail]="d.detail"
                />
              </dt>
              <dd class="name">{{ d.name }}</dd>
              <dd class="meaning">{{ d.short }} · {{ d.nameEn }}</dd>
            </div>
          }
        </dl>
      </sfl-card>

      <sfl-card
        title="Результат и показатели"
        data-testid="symbols-metrics"
      >
        <dl class="symbols">
          @for (k of metrics; track k) {
            <div
              class="symbol"
              [attr.data-symbol]="k"
            >
              <dt><sfl-metric-tile [kind]="k" /></dt>
              <dd class="name">{{ tiles[k].name }}</dd>
              <dd class="meaning">{{ tiles[k].hint }}</dd>
            </div>
          }
          <div
            class="symbol"
            data-symbol="form"
          >
            <dt><sfl-form-dots form="WDL" /></dt>
            <dd class="name">Форма</dd>
            <dd class="meaning">Результаты последних матчей, слева направо.</dd>
          </div>
        </dl>
      </sfl-card>

      <sfl-card
        title="Иконки статистики"
        data-testid="symbols-stats"
      >
        <p class="k-small k-muted">
          Числа игрока в списках выбора и в драфте: значок и число, название — в
          подсказке.
        </p>
        <dl class="symbols">
          @for (m of stats; track m.key) {
            <div
              class="symbol"
              [attr.data-symbol]="m.key"
            >
              <dt>
                <sfl-icon
                  [name]="m.icon"
                  [size]="22"
                />
              </dt>
              <dd class="name">{{ m.name }}</dd>
              <dd class="meaning">{{ m.meaning }}</dd>
            </div>
          }
        </dl>
      </sfl-card>

      <sfl-card
        title="События матча"
        data-testid="symbols-events"
      >
        <dl class="symbols">
          @for (e of events; track e.icon) {
            <div
              class="symbol"
              [attr.data-symbol]="e.icon"
            >
              <dt>
                <sfl-icon
                  [name]="e.icon"
                  [size]="22"
                />
              </dt>
              <dd class="name">{{ e.name }}</dd>
              <dd class="meaning">{{ e.meaning }}</dd>
            </div>
          }
        </dl>
      </sfl-card>

      <sfl-card
        title="Люди и награды"
        data-testid="symbols-people"
      >
        <dl class="symbols">
          @for (p of people; track p.icon) {
            <div
              class="symbol"
              [attr.data-symbol]="p.icon"
            >
              <dt [class]="p.tone ?? ''">
                <sfl-icon
                  [name]="p.icon"
                  [size]="22"
                />
              </dt>
              <dd class="name">{{ p.name }}</dd>
              <dd class="meaning">{{ p.meaning }}</dd>
            </div>
          }
        </dl>
      </sfl-card>

      <sfl-card
        title="Метки правил"
        data-testid="symbols-marks"
      >
        <dl class="symbols">
          @for (m of marks; track m.kind) {
            <div
              class="symbol"
              [attr.data-symbol]="m.kind"
            >
              <dt><sfl-rule-mark [kind]="m.kind" /></dt>
              <dd class="name">{{ m.name }}</dd>
              <dd class="meaning">{{ m.meaning }}</dd>
            </div>
          }
        </dl>
      </sfl-card>
    </div>
  `,
})
export class SymbolsPageComponent {
  protected readonly roles = ROLE_SYMBOLS;
  protected readonly details = DETAIL_SYMBOLS;
  protected readonly sides = SIDE_SYMBOLS;
  protected readonly metrics = METRIC_ORDER;
  protected readonly tiles = METRIC_TILES;
  protected readonly stats = STAT_SYMBOLS;
  protected readonly events = EVENT_SYMBOLS;
  protected readonly people = PEOPLE_SYMBOLS;
  protected readonly marks = MARK_SYMBOLS;
}
