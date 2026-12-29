import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { GameAlbumComponent, MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { GameMediaStripComponent } from '../game-media-strip.component';

/**
 * The photos and videos of the game on the step Review (S15.21): the album as visitors will see it,
 * and the strip that puts it in order (S15.24). Only for who keeps the photos; without photos there is no block.
 */
@Component({
  selector: 'sfl-wizard-review-media',
  imports: [GameAlbumComponent, GameMediaStripComponent, ...KIT],
  providers: [MediaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    section {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    @if (items().length) {
      <section aria-labelledby="wz-media-h">
        <h3 id="wz-media-h">Photo and video · {{ items().length }}</h3>
        <sfl-game-album [media]="visible()" />
        <sfl-game-media-strip
          [gameId]="w.store.gameId()!"
          [squad]="w.squadToMark()"
          [everybody]="w.everybodyToMark()"
          [nameOf]="nameOf"
          [locked]="w.mediaLocked()"
          [(items)]="items"
        />
      </section>
    }
  `,
})
export class WizardReviewMediaComponent {
  protected readonly w = inject(WizardState);
  private readonly media = inject(MediaService);
  private readonly asked = computed(() =>
    this.features.isOn('FF_ADMIN_WIZARD_MEDIA') && this.auth.can('media.manage')
      ? this.w.store.gameId()
      : null,
  );
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);

  protected readonly items = signal<readonly MediaDTO[]>([]);
  /** A hidden one is not for visitors, so not in the album. */
  protected readonly visible = computed(() =>
    this.items().filter(m => m.status !== 'hidden'),
  );
  protected readonly nameOf = (id: string) => this.w.nameOf(id);

  constructor() {
    effect(onCleanup => {
      const gameId = this.asked();
      if (!gameId) return;
      const sub = untracked(() =>
        this.media
          .find({
            gameId,
            all: true,
            sort: 'old',
            limit: 200,
          })
          .pipe(toResult())
          // The review is worth reading without the photos
          .subscribe(result => this.items.set(result.ok ? result.value : [])),
      );
      onCleanup(() => sub.unsubscribe());
    });
  }
}
