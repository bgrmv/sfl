import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  PlaceShiftComponent,
  PlayerChipComponent,
  signed,
  type RankingRow,
} from '@entities/player';
import type { PlaceShift } from '@sfl/domain';
import { KIT } from '@shared/ui/kit';
import { bestOf, podium, sharingLast } from '../model/stats-leaders';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { STATS_TEXTS } from '../i18n';

/**
 * Who leads (S10.189): the first three of the table and the best by goals, assists, plus-minus
 * and MVP, of the same games and filters as the table below.
 */
@Component({
  selector: 'sfl-stats-leaders',
  imports: [PlaceShiftComponent, PlayerChipComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: var(--sfl-gap);
    }
    ol,
    ul {
      display: grid;
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ol {
      grid-template-columns: 5fr 4fr;
    }
    li {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
      padding: 14px var(--sfl-pad-card);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
    }
    /* The leader stands on the black board of the league in both themes */
    .lead {
      grid-row: span 2;
      gap: 20px;
      padding: 24px;
      background: var(--sfl-bg);
      border-color: var(--sfl-accent);
    }
    .lead:only-child {
      grid-column: 1 / -1;
    }
    .place {
      font: 700 32px/1 var(--sfl-font-head);
      color: var(--sfl-muted);
    }
    .points {
      margin-left: auto;
      font: 700 32px/1 var(--sfl-font-head);
      color: var(--sfl-accent);
      text-align: right;
    }
    .points small {
      display: block;
      margin-top: 4px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .lead .place {
      font-size: 56px;
      color: var(--sfl-accent);
    }
    .lead .points {
      font-size: 56px;
    }
    .who {
      display: grid;
      gap: 6px;
      min-width: 0;
      justify-items: start;
    }
    .who sfl-player-chip {
      font: 600 20px var(--sfl-font-head);
    }
    .lead .who sfl-player-chip {
      font-size: 28px;
    }
    .facts {
      font: 400 var(--sfl-fs-xs) var(--sfl-font-body);
    }
    .narrow {
      display: none;
    }
    p {
      margin: 0;
    }
    ul {
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    }
    ul li {
      flex-wrap: wrap;
      gap: 6px 10px;
      padding: 12px var(--sfl-pad-card);
    }
    .label {
      flex: 1 0 100%;
      font-size: var(--sfl-fs-label);
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    ul .points {
      font-size: 26px;
    }
    @media (max-width: 720px) {
      .wide {
        display: none;
      }
      .narrow {
        display: inline;
      }
      ol {
        grid-template-columns: 1fr;
        gap: 8px;
      }
      li {
        gap: 12px;
        padding: 10px 12px;
      }
      .lead {
        gap: 12px;
        padding: 16px 12px;
      }
      .lead .place,
      .lead .points {
        font-size: 40px;
      }
      .lead .who sfl-player-chip {
        font-size: 22px;
      }
      .place,
      .points {
        font-size: 24px;
      }
      .who sfl-player-chip {
        font-size: 16px;
      }
      /* The rest of the leaders in two columns: the list below stays near */
      ul {
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      ul li {
        padding: 10px 12px;
      }
      ul sfl-avatar {
        display: none;
      }
      ul .points {
        font-size: 20px;
      }
    }
  `,
  template: `
    @if (top().length) {
      <ol [attr.aria-label]="t().leaders.byPoints">
        @for (r of top(); track r.id; let first = $first) {
          <li
            [class.lead]="first"
            [attr.data-theme]="first ? 'dark' : null"
          >
            <span class="place">
              <span class="k-visually-hidden">{{ t().leaders.place }}</span>
              {{ r.rank }}
            </span>
            <sfl-avatar
              [text]="r.ini"
              [size]="first ? 64 : 40"
              [src]="r.avatar"
            />
            <div class="who">
              <sfl-player-chip
                [picture]="false"
                [playerId]="r.id"
                [name]="r.name"
                [wraps]="true"
                [deceased]="r.deceased"
                [bold]="true"
              >
                <span class="facts">
                  {{ l().games(r.days) }} ·
                  <span class="wide">
                    {{ num(r.goals) }} {{ t().words.goals(r.goals) }} ·
                    {{ num(r.assists) }} {{ t().words.assists(r.assists) }}
                  </span>
                  <span class="narrow">
                    {{ num(r.goals) }} + {{ num(r.assists) }}
                  </span>
                  @if (trends().get(r.id)) {
                    <sfl-place-shift [shift]="trends().get(r.id)" />
                  }
                </span>
              </sfl-player-chip>
              <sfl-form-dots
                [form]="r.form"
                [injured]="r.formInjured"
              />
            </div>
            <span class="points">
              {{ num(r.pts) }}
              <small>{{ t().words.points(r.pts) }}</small>
            </span>
          </li>
        }
      </ol>
      @if (sharing().length) {
        <p class="k-hint">
          <sfl-people-text
            [text]="t().leaders.sharing(sharingText())"
            [people]="sharing()"
          />
        </p>
      }
    }
    @if (best().length) {
      <ul [attr.aria-label]="t().leaders.byNumber">
        @for (b of best(); track b.key) {
          <li [attr.data-best]="b.key">
            <span class="label">
              {{ b.key === 'pm' ? t().leaders.plusMinus : m()[b.key].short }}
            </span>
            <sfl-avatar
              [text]="b.row.ini"
              [size]="32"
              [src]="b.row.avatar"
            />
            <sfl-player-chip
              [picture]="false"
              [playerId]="b.row.id"
              [name]="b.row.name"
              [wraps]="true"
              [deceased]="b.row.deceased"
              [bold]="true"
            >
              {{
                b.others ? t().leaders.more(b.others) : l().games(b.row.days)
              }}
            </sfl-player-chip>
            <span class="points">
              {{ b.key === 'pm' ? signed(b.value) : num(b.value) }}
            </span>
          </li>
        }
      </ul>
    }
  `,
})
export class StatsLeadersComponent {
  /** The rows of the table by points, the search aside. */
  readonly rows = input.required<readonly RankingRow[]>();
  readonly trends = input<ReadonlyMap<string, PlaceShift>>(new Map());

  protected readonly top = computed(() => podium(this.rows()));
  protected readonly sharing = computed(() => sharingLast(this.rows()));
  protected readonly sharingText = computed(() =>
    this.sharing()
      .map(p => p.name)
      .join(', '),
  );
  protected readonly best = computed(() => bestOf(this.rows()));
  protected readonly t = STATS_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly m = METRIC_TEXTS;
  protected readonly num = numberText;
  protected readonly signed = signed;
}
