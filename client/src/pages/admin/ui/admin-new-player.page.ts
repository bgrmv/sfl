import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PlayersService, type IPlayerDTO } from '@entities/player';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import {
  createBodyOf,
  EMPTY_PROFILE,
  type PlayerProfileFields,
} from '../model/player-profile';
import { PlayerProfileFormComponent } from './player-profile-form';

/**
 * Add player (S10.106): a page of its own instead of the old dialog. The player and the
 * person are created together; then his card opens.
 */
@Component({
  selector: 'sfl-admin-new-player-page',
  imports: [PlayerProfileFormComponent, RouterLink, ...KIT],
  providers: [PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_NEW_PLAYER'"
    >
      <a
        *sflPage="'/admin/players'"
        class="k-small"
        routerLink="/admin/players"
      >
        ← Players
      </a>
      <sfl-page-head
        title="Add player"
        lead="A newcomer or a player from the old notes. The nickname, the first and the last name are required; the rest helps to tell namesakes apart."
      />
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      <sfl-player-profile-form
        submitLabel="Add player"
        [value]="empty"
        [busy]="busy()"
        (saved)="create($event)"
      >
        <a
          *sflPage="'/admin/players'"
          sflBtn
          variant="ghost"
          routerLink="/admin/players"
        >
          Cancel
        </a>
      </sfl-player-profile-form>
    </div>
  `,
})
export class AdminNewPlayerPageComponent {
  private readonly players = inject(PlayersService);
  private readonly router = inject(Router);
  protected readonly empty = EMPTY_PROFILE;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected create(fields: PlayerProfileFields) {
    this.busy.set(true);
    this.error.set('');
    this.players
      .create(createBodyOf(fields) as unknown as IPlayerDTO)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        const id = result.value[0]?.id;
        void this.router.navigate(
          id ? ['/admin/players', id] : ['/admin/players'],
        );
      });
  }
}
