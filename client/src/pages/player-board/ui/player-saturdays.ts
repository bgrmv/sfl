import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import { barsOf, type SaturdayGame } from '../model/player-summary';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { PLAYER_PAGE_TEXTS } from '../i18n';

/** A phone shows this many of the last games at first. */
const LAST = 10;

/**
 * Points in every game of the season (S10.192). A computer has a column for each game, the first
 * on the left; a phone a row for each, the last on top, so nothing scrolls sideways.
 */
@Component({
  selector: 'sfl-player-saturdays',
  imports: [NgTemplateOutlet, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cell {
      color: var(--sfl-text);
      text-decoration: none;
    }
    .W {
      --bar: var(--sfl-fill);
    }
    .L {
      --bar: var(--sfl-neg);
    }
    .bar {
      position: absolute;
      min-width: 2px;
      min-height: 2px;
      border-radius: 2px;
      background: var(--bar, var(--sfl-muted));
    }
    b {
      font: 600 18px/1 var(--sfl-font-head);
    }
    .columns {
      display: flex;
      gap: 4px;
    }
    .columns li {
      flex: 1 1 0;
      min-width: 0;
      max-width: 72px;
    }
    .columns .cell {
      display: grid;
      gap: 6px;
      justify-items: center;
      padding-top: 22px;
      border-radius: var(--sfl-radius);
      font-size: var(--sfl-fs-xs);
    }
    .columns a[href]:hover {
      background: var(--sfl-surface-2);
    }
    .columns .plot {
      position: relative;
      width: 100%;
      height: 132px;
    }
    .columns .bar {
      inset-inline: 0;
      bottom: calc(var(--from) * 1%);
      height: calc(var(--size) * 1%);
    }
    .columns b {
      position: absolute;
      inset-inline: 0;
      bottom: calc((var(--from) + var(--size)) * 1% + 5px);
      text-align: center;
    }
    .columns .miss {
      position: absolute;
      inset: auto 0 0;
      color: var(--sfl-muted);
      text-align: center;
    }
    .n {
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
    }
    .rows,
    .more {
      display: none;
    }
    p {
      margin: 12px 0 0;
    }
    @media (max-width: 720px) {
      .columns {
        display: none;
      }
      .rows {
        display: block;
      }
      .more {
        display: inline-flex;
        margin-top: 10px;
      }
      .rows .cell {
        display: grid;
        grid-template-columns: 62px 1fr 28px 20px;
        align-items: center;
        gap: 10px;
        min-height: 40px;
        border-top: 1px solid var(--sfl-border);
        font-size: var(--sfl-fs-sm);
      }
      .rows .plot {
        position: relative;
        height: 14px;
      }
      .rows .bar {
        inset-block: 0;
        left: calc(var(--from) * 1%);
        width: calc(var(--size) * 1%);
      }
      .rows b {
        text-align: right;
      }
      .rows .miss {
        grid-column: 2 / -1;
        color: var(--sfl-muted);
      }
    }
  `,
  template: `
    <ol class="columns">
      @for (g of cells(); track g.number) {
        <li>
          <ng-container
            [ngTemplateOutlet]="link"
            [ngTemplateOutletContext]="{ $implicit: g, inside: column }"
          />
        </li>
      }
    </ol>
    <ol
      class="rows"
      reversed
    >
      @for (g of rows(); track g.number) {
        <li>
          <ng-container
            [ngTemplateOutlet]="link"
            [ngTemplateOutletContext]="{ $implicit: g, inside: row }"
          />
        </li>
      }
    </ol>
    @if (cells().length > rows().length) {
      <button
        sflBtn
        class="more"
        variant="ghost"
        size="sm"
        type="button"
        (click)="all.set(true)"
      >
        {{ t().showAllGames(cells().length) }}
      </button>
    }
    <p class="k-hint">
      {{ t().saturdaysHint }}
      <ng-container *sflPage="'/games/details/:season/:number'">
        {{ t().openGame }}
      </ng-container>
    </p>

    <ng-template
      #link
      let-g
      let-inside="inside"
    >
      <a
        class="cell"
        [class]="g.outcome"
        [style.--from]="g.from"
        [style.--size]="g.size"
        [routerLink]="['/games/details', season(), g.number] | sflPage"
        [attr.aria-label]="g.text"
        [title]="g.text"
      >
        <ng-container
          [ngTemplateOutlet]="inside"
          [ngTemplateOutletContext]="{ $implicit: g }"
        />
      </a>
    </ng-template>

    <ng-template
      #column
      let-g
    >
      <span class="plot">
        @if (g.points === null) {
          <span class="miss">–</span>
        } @else {
          <span class="bar"></span>
          <b>{{ num(g.points) }}</b>
        }
      </span>
      <span class="n">{{ g.number }}</span>
      <span>{{ g.letter }}</span>
    </ng-template>
    <ng-template
      #row
      let-g
    >
      <span class="n">{{ l().game(g.number) }}</span>
      @if (g.points === null) {
        <span class="miss">{{ t().cell.missed }}</span>
      } @else {
        <span class="plot"><span class="bar"></span></span>
        <b>{{ num(g.points) }}</b>
        <sfl-form-dots [form]="g.outcome ?? ''" />
      }
    </ng-template>
  `,
})
export class PlayerSaturdaysComponent {
  readonly games = input.required<readonly SaturdayGame[]>();
  /** The year the season ends in. */
  readonly season = input.required<string>();
  protected readonly all = signal(false);
  protected readonly t = PLAYER_PAGE_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly num = numberText;
  protected readonly cells = computed(() => {
    const bars = barsOf(this.games().map(g => g.points));
    const l = LEAGUE_TEXTS();
    const t = PLAYER_PAGE_TEXTS();
    return this.games().map((g, i) => ({
      ...g,
      ...bars[i],
      letter: l.outcomes[g.outcome as 'W']?.letter ?? g.outcome ?? '',
      text:
        `${l.game(g.number)}: ` +
        (g.points === null
          ? t.cell.missed
          : [l.points(g.points), t.outcomes[g.outcome as 'W']]
              .filter(Boolean)
              .join(', ')),
    }));
  });
  protected readonly rows = computed(() => {
    const newest = [...this.cells()].reverse();
    return this.all() ? newest : newest.slice(0, LAST);
  });
}
