import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { seasonLabel, weeksInSeason } from '@sfl/domain';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService, KIT } from '@shared/ui/kit';
import { SeasonClosingState } from '../model/season-closing';

/**
 * The call to close the season that is over (S10.140): on the home of the admin area, and in the
 * wizard at the last game of that season. Only for those who may close it.
 */
@Component({
  selector: 'sfl-season-close-banner',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shown(); as season) {
      <div
        class="k-callout k-row k-between"
        role="status"
      >
        <span>
          Season {{ label(season) }} is over: record its results and start the
          next one.
        </span>
        <a
          *sflPage="'/admin/season-close'"
          sflBtn
          size="sm"
          routerLink="/admin/season-close"
          [queryParams]="{ season }"
        >
          Close season {{ label(season) }}
        </a>
      </div>
    }
  `,
})
export class SeasonCloseBannerComponent {
  private readonly state = inject(SeasonClosingState);
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);
  private readonly allowed = computed(
    () =>
      this.features.isOn('FF_ADMIN_PAGE_SEASON_CLOSE') &&
      this.auth.can('season.close'),
  );
  protected readonly label = seasonLabel;

  /** In the wizard: the game on the screen. */
  readonly game = input<{
    season: number;
    number: number;
    status: string;
  } | null>(null);

  /** The last game of a season with its status: a save of it may end the season. */
  private readonly lastGame = computed(() => {
    const game = this.game();
    return game && game.season && game.number === weeksInSeason(game.season)
      ? `${game.season}:${game.status}`
      : null;
  });

  protected readonly shown = computed(() => {
    const season = this.state.pending();
    if (!this.allowed() || !season) return null;
    const game = this.game();
    return !game || (this.lastGame() && game.season === season) ? season : null;
  });

  constructor() {
    if (!this.allowed()) return;
    effect(() => {
      if (this.lastGame()) untracked(() => this.state.refresh());
      else if (!this.game()) untracked(() => this.state.ensure());
    });
  }
}
