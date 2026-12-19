import { steadyLoading } from '@shared/ui/kit';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MissingGamesStore, SeasonStore } from '@entities/game';
import { saturdaysOfSeason, seasonLabel } from '@sfl/domain';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Missing games: the Saturdays in the past that have no game yet, of the working season of the
 * menu only (S10.103). A date opens the wizard with that day (LIVE, FF_ADMIN_MISSING).
 */
@Component({
  selector: 'sfl-admin-missing-page',
  imports: [...KIT, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    details {
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      margin-bottom: 8px;
      background: var(--sfl-surface);
    }
    summary {
      display: flex;
      align-items: baseline;
      gap: 10px;
      padding: 12px 16px;
      cursor: pointer;
      font: 700 20px var(--sfl-font-head);
    }
    summary small {
      font: 400 13px var(--sfl-font-body);
      color: var(--sfl-muted);
    }
    ul {
      list-style: none;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0 16px 16px;
    }
    a.day {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      min-width: 64px;
      padding: 6px 10px;
      border-radius: var(--sfl-radius);
      border: 1px dashed var(--sfl-muted);
      color: var(--sfl-text);
      font-size: 13px;
      text-decoration: none;
    }
    a.day:hover {
      border-color: var(--sfl-accent);
    }
    a.day b {
      font: 700 18px var(--sfl-font-head);
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_MISSING'"
    >
      <sfl-page-head
        title="Missing games"
        lead="Saturdays that have passed and have no game yet. Pick a day to fill it in."
      />
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (!groups().length) {
        <sfl-state
          icon="check"
          title="Nothing is missing"
          [text]="
            'Every Saturday of ' + seasonName() + ' up to today has a game.'
          "
        />
      }
      @for (g of loading() ? [] : groups(); track g.season) {
        <details [open]="g.season === season()">
          <summary>
            {{ g.label }}
            <small>
              {{ g.days.length }}
              {{ g.days.length === 1 ? 'game' : 'games' }}
            </small>
          </summary>
          <ul [attr.aria-label]="'Missing games of ' + g.label">
            @for (d of g.days; track d.number) {
              <li>
                @if (canEdit()) {
                  <a
                    class="day"
                    routerLink="/admin/wizard"
                    [queryParams]="{ date: d.iso }"
                    [attr.aria-label]="'Game ' + d.number + ', ' + d.text"
                  >
                    <span>{{ d.number }}</span>
                    <b>{{ d.day }}</b>
                    <span>{{ d.month }}</span>
                  </a>
                }
              </li>
            }
          </ul>
        </details>
      }
    </div>
  `,
})
export class AdminMissingPageComponent {
  protected readonly missing = inject(MissingGamesStore);
  protected readonly loading = steadyLoading(
    computed(() => !this.missing.loaded() || this.missing.loading()),
  );
  protected readonly season = inject(SeasonStore).season;
  private readonly auth = inject(AuthService);
  protected readonly canEdit = computed(() => this.auth.can('games.edit'));

  protected readonly seasonName = computed(() => seasonLabel(this.season()));
  /** The working season only, with the dates of its missing Saturdays, the newest first. */
  protected readonly groups = computed(() =>
    this.missing
      .seasons()
      .filter(s => s.season === this.season())
      .map(s => {
        const saturdays = saturdaysOfSeason(s.season);
        return {
          season: s.season,
          label: seasonLabel(s.season),
          days: [...s.numbers]
            .sort((a, b) => b - a)
            .map(number => {
              const at = saturdays[number - 1];
              const month = MONTHS[at.getUTCMonth()];
              return {
                number,
                iso: at.toISOString().slice(0, 10),
                day: at.getUTCDate(),
                month,
                text: `${at.getUTCDate()} ${month} ${at.getUTCFullYear()}`,
              };
            }),
        };
      }),
  );
}
