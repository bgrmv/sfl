import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  PlaceShiftComponent,
  PlayerChipComponent,
  signed,
  type RankingRow,
} from '@entities/player';
import type { PlaceShift } from '@sfl/domain';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { KIT } from '@shared/ui/kit';
import { STATS_TEXTS } from '../i18n';

/**
 * The ranking in short lines (S10.189): the place, the player, the main numbers and the points
 * with a bar against the leader. Never wider than a phone; the full table is the other view.
 */
@Component({
  selector: 'sfl-stats-lines',
  imports: [PlaceShiftComponent, PlayerChipComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ol {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
      gap: 0 var(--sfl-gap-lg);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      position: relative;
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      padding: 10px 0 14px;
    }
    .place {
      flex: none;
      min-width: 24px;
      font: 700 18px var(--sfl-font-head);
      color: var(--sfl-muted);
    }
    sfl-player-chip {
      flex: 1;
    }
    .points {
      flex: none;
      min-width: 28px;
      font: 700 22px var(--sfl-font-head);
      text-align: right;
    }
    .meter {
      position: absolute;
      inset: auto 0 0;
      height: 3px;
      background: var(--sfl-chip);
    }
    .meter i {
      display: block;
      height: 100%;
      background: var(--sfl-accent);
    }
    @media (max-width: 420px) {
      sfl-form-dots {
        display: none;
      }
    }
  `,
  template: `
    <ol [attr.aria-label]="label() || t().ranking">
      @for (r of rows(); track r.id) {
        <li>
          <span class="place">{{ r.rank }}</span>
          <sfl-avatar
            [text]="r.ini"
            [size]="36"
            [src]="r.avatar"
            [deceased]="r.deceased"
          />
          <sfl-player-chip
            [picture]="false"
            [playerId]="r.id"
            [name]="r.name"
            [wraps]="true"
            [bold]="true"
          >
            {{ l().games(r.days) }} · {{ num(r.goals) }} +
            {{ num(r.assists) }} ·
            {{ signed(r.pm) }}
            <sfl-place-shift [shift]="trends().get(r.id)" />
          </sfl-player-chip>
          <sfl-form-dots
            [form]="r.form"
            [injured]="r.formInjured"
          />
          <span class="points">
            {{ num(r.pts) }}
            <span class="k-visually-hidden">{{ t().words.points(r.pts) }}</span>
          </span>
          <span
            class="meter"
            aria-hidden="true"
          >
            <i [style.width.%]="part(r)"></i>
          </span>
        </li>
      }
    </ol>
    <p class="k-hint">
      {{ t().linesHint }}
    </p>
  `,
})
export class StatsLinesComponent {
  readonly rows = input.required<readonly RankingRow[]>();
  /** The points of the leader: the whole bar. */
  readonly most = input.required<number>();
  readonly trends = input<ReadonlyMap<string, PlaceShift>>(new Map());
  /** Empty: "Player ranking" in the language of the page. */
  readonly label = input('');

  protected readonly t = STATS_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly num = numberText;

  protected readonly signed = signed;
  protected readonly part = (r: RankingRow) => shareOf(r.pts, this.most());
}

/** The part of the bar, 0–100: nothing for no points or a fine. */
export const shareOf = (points: number, most: number): number =>
  most > 0 ? Math.max(0, Math.round((points / most) * 100)) : 0;
