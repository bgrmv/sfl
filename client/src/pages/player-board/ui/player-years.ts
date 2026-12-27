import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { barsOf } from '../model/player-summary';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { PLAYER_PAGE_TEXTS } from '../i18n';

export interface PlayerYear {
  key: string;
  season: string;
  points: number;
  games: number;
  goals: number;
  assists: number;
}

/** The seasons side by side (S10.192): a press opens the season on the page. */
@Component({
  selector: 'sfl-player-years',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      display: flex;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      flex: 1 1 0;
      min-width: 0;
      max-width: 160px;
    }
    button {
      display: grid;
      gap: 6px;
      width: 100%;
      padding: 6px 4px;
      border: 0;
      border-radius: var(--sfl-radius);
      background: none;
      color: var(--sfl-text);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    button:hover {
      background: var(--sfl-surface-2);
    }
    .points {
      font: 600 24px/1.1 var(--sfl-font-head);
    }
    .plot {
      position: relative;
      height: 110px;
    }
    .bar {
      position: absolute;
      inset-inline: 0;
      bottom: calc(var(--from) * 1%);
      height: calc(var(--size) * 1%);
      min-height: 2px;
      border-radius: 2px;
      background: var(--sfl-chip);
    }
    [aria-pressed='true'] .points {
      color: var(--sfl-accent);
    }
    [aria-pressed='true'] .bar {
      background: var(--sfl-fill);
    }
    p {
      margin: 12px 0 0;
    }
    .small {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    @media (max-width: 720px) {
      ol {
        gap: 4px;
      }
      button {
        padding-inline: 2px;
      }
      .small {
        font-size: var(--sfl-fs-xs);
        white-space: nowrap;
      }
    }
  `,
  template: `
    <ol>
      @for (y of columns(); track y.key) {
        <li>
          <button
            type="button"
            [attr.aria-pressed]="y.key === current()"
            [style.--from]="y.from"
            [style.--size]="y.size"
            (click)="chosen.emit(y.key)"
          >
            <span class="points">{{ num(y.points) }}</span>
            <span class="plot"><span class="bar"></span></span>
            <strong>{{ y.season }}</strong>
            <span class="small">
              {{ l().games(y.games) }}
              <br />
              {{ y.goals }} + {{ y.assists }}
            </span>
          </button>
        </li>
      }
    </ol>
    <p class="k-hint">
      {{ t().yearsHint }}
    </p>
  `,
})
export class PlayerYearsComponent {
  /** The oldest first. */
  readonly years = input.required<readonly PlayerYear[]>();
  readonly current = input<string>('');
  readonly chosen = output<string>();
  protected readonly t = PLAYER_PAGE_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly num = numberText;
  protected readonly columns = computed(() => {
    const bars = barsOf(this.years().map(y => y.points));
    return this.years().map((y, i) => ({ ...y, ...bars[i] }));
  });
}
