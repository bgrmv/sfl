import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PlayersService } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import { AddPlayerComponent } from './add-player';

const MODES = ['Full profile', 'Quick add'] as const;

/**
 * Add player (S10.106): a page of its own instead of the old dialog. The player and the
 * person are created together; then his card opens. Quick add (S10.46) hides what can wait.
 */
@Component({
  selector: 'sfl-admin-new-player-page',
  imports: [AddPlayerComponent, RouterLink, ...KIT],
  providers: [PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_NEW_PLAYER'"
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
      <sfl-segmented
        label="How much to fill in"
        [options]="modes"
        [value]="mode()"
        (changed)="mode.set($any($event))"
      />
      <sfl-add-player
        [quick]="mode() === 'Quick add'"
        [more]="true"
        (added)="open($event.id)"
      >
        <a
          *sflPage="'/admin/players'"
          sflBtn
          variant="ghost"
          routerLink="/admin/players"
        >
          Cancel
        </a>
      </sfl-add-player>
    </div>
  `,
})
export class AdminNewPlayerPageComponent {
  private readonly router = inject(Router);
  protected readonly modes = MODES;
  protected readonly mode = signal<(typeof MODES)[number]>('Full profile');

  protected open(id: string) {
    void this.router.navigate(id ? ['/admin/players', id] : ['/admin/players']);
  }
}
