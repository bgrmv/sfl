import { inject, Service, signal } from '@angular/core';
import { PlayerClaimsService } from '@entities/player-claim';
import type { PlayerClaim } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';

/**
 * "This is me" claims that wait (S10.91), shared by the sidebar (the count) and
 * the page, so a decision in one place changes the other.
 */
@Service()
export class AdminClaimsQueue {
  private readonly service = inject(PlayerClaimsService);
  private readonly auth = inject(AuthService);
  private readonly notify = injectNotifier();

  readonly queue = signal<PlayerClaim[]>([]);
  readonly loading = signal(true);
  private loaded = false;

  /** Loads once, and only for those who may answer: the others would get 403. */
  load() {
    if (this.loaded) return;
    if (!this.auth.can('claims.answer')) {
      this.loading.set(false);
      return;
    }
    this.loaded = true;
    this.service
      .queue()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        result.match({
          ok: list => this.queue.set(list),
          err: error => {
            this.loaded = false;
            this.notify.error(error);
          },
        });
      });
  }

  approve(claim: PlayerClaim) {
    this.service
      .approve(claim.id)
      .pipe(toResult())
      .subscribe(result =>
        result.match({
          ok: () => {
            // The other claims on the same player are turned down by the server
            this.queue.update(list =>
              list.filter(c => c.player.id !== claim.player.id),
            );
            this.notify.success(`Linked to ${claim.player.displayName}`);
          },
          err: error => this.notify.error(error),
        }),
      );
  }

  reject(claim: PlayerClaim, reason: string) {
    this.service
      .reject(claim.id, reason)
      .pipe(toResult())
      .subscribe(result =>
        result.match({
          ok: () => {
            this.queue.update(list => list.filter(c => c.id !== claim.id));
            this.notify.success('Claim turned down');
          },
          err: error => this.notify.error(error),
        }),
      );
  }
}
