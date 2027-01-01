import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { numberText, percentText } from '@shared/i18n';
import { KIT } from '@shared/ui/kit';
import { GAME_TEXTS } from '../i18n';
import { squadRows, type ForecastNumbers } from '../lib/squad-rows';

type Percents = readonly [number, number];

/**
 * The forecast of a game and, once it is played, the reality on the same scale (S10.149); the
 * points behind the percents, the unexpected win and the squads compared (S10.237).
 */
@Component({
  selector: 'sfl-game-forecast',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: var(--sfl-gap);
    }
    h3 {
      margin: 0 0 4px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    p {
      margin: 0;
    }
    .points {
      margin-top: 4px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .upset {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
    }
    table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    tr {
      border-top: 1px solid var(--sfl-border);
    }
    td {
      padding: 8px 4px;
      font: 400 var(--sfl-fs-h3) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    td:first-child {
      text-align: right;
    }
    th {
      width: 46%;
      padding: 8px 6px;
      font-weight: 600;
      font-size: var(--sfl-fs-sm);
      text-align: center;
    }
    th small {
      display: block;
      font-weight: 400;
      color: var(--sfl-muted);
    }
    /* Not by the colour alone */
    .lead {
      font-weight: 700;
      color: var(--sfl-accent);
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
  template: `
    <div data-expected>
      <h3>{{ t().expected }}</h3>
      <sfl-split-bar
        unit="%"
        [a]="expected()[0]"
        [b]="expected()[1]"
        [aLabel]="aName()"
        [aPerson]="aPerson()"
        [bLabel]="bName()"
        [bPerson]="bPerson()"
        [aColor]="aColor()"
        [bColor]="bColor()"
      />
      @if (numbers()?.points; as p) {
        <p class="points">
          {{ t().points(num(p.expected[0]), num(p.expected[1])) }}
        </p>
      }
    </div>
    @if (real(); as r) {
      <div data-real>
        <h3>{{ t().real }}</h3>
        <sfl-split-bar
          unit="%"
          [a]="r[0]"
          [b]="r[1]"
          [aLabel]="aName()"
          [aPerson]="aPerson()"
          [bLabel]="bName()"
          [bPerson]="bPerson()"
          [aColor]="aColor()"
          [bColor]="bColor()"
        />
        @if (numbers()?.points; as p) {
          <p class="points">
            {{ t().made(num(p.real[0]), num(p.real[1])) }}
          </p>
        }
      </div>
    }
    @if (upset(); as percent) {
      <p
        class="upset"
        data-upset
      >
        <sfl-badge>{{ t().upset }}</sfl-badge>
        &ngsp;
        <span>{{ t().upsetText(asPercent(percent)) }}</span>
      </p>
    }
    <p class="k-hint">
      {{ t().hint }}
    </p>
    @if (squads().length) {
      <div data-squads>
        <h3>{{ t().squadsTitle }}</h3>
        <table>
          <caption class="k-visually-hidden">
            {{ t().squadsTitle }}
          </caption>
          <thead class="k-visually-hidden">
            <tr>
              <th scope="col">{{ aName() }}</th>
              <th scope="col">{{ t().measure }}</th>
              <th scope="col">{{ bName() }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of squads(); track r.key) {
              <tr>
                <td>
                  <span [class.lead]="r.lead === 'a'">{{ r.a }}</span>
                </td>
                <th scope="row">
                  {{ r.label }}
                  @if (r.gap) {
                    <small>{{ t().gap(r.gap) }}</small>
                    &ngsp;
                  }
                </th>
                <td>
                  <span [class.lead]="r.lead === 'b'">{{ r.b }}</span>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <p class="k-hint">{{ t().squadsHint }}</p>
      </div>
    }
  `,
})
export class GameForecastComponent {
  protected readonly t = computed(() => GAME_TEXTS().forecast);
  readonly expected = input.required<Percents>();
  /** `null`: the game is not played yet. */
  readonly real = input<Percents | null>(null);
  /** The points and the squads; absent in a game ahead and in one stored before S10.236. */
  readonly numbers = input<ForecastNumbers | null>(null);
  /** What the forecast gave the winner of an unexpected win; `null`: it was no such win. */
  readonly upset = input<number | null>(null);
  protected readonly squads = computed(() => squadRows(this.numbers() ?? {}));
  protected readonly num = (n: number) => numberText(n);
  protected readonly asPercent = (n: number) => percentText(n / 100);
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
}
