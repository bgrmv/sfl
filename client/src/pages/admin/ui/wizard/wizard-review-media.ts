import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  coverOf,
  GameAlbumComponent,
  MediaService,
  mediaUrl,
} from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The photos and videos of the game on the step Review (S15.21): the album as visitors will see it,
 * and the choice of its preview. Only for who keeps the photos; without photos there is no block.
 */
@Component({
  selector: 'sfl-wizard-review-media',
  imports: [GameAlbumComponent, ...KIT],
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
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .choice {
      display: flex;
      gap: 8px;
      padding: 4px;
      overflow-x: auto;
    }
    .choice label {
      position: relative;
      flex: none;
      cursor: pointer;
    }
    .choice img {
      display: block;
      width: 96px;
      height: 72px;
      object-fit: cover;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .choice input {
      position: absolute;
      top: 4px;
      left: 4px;
    }
    .choice label:has(input:checked) img {
      outline: 3px solid var(--sfl-accent);
    }
    .video {
      position: absolute;
      right: 4px;
      bottom: 4px;
      padding: 0 6px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 70%);
      color: #fff;
      font-size: var(--sfl-fs-xs);
    }
  `,
  template: `
    @if (items().length) {
      <section aria-labelledby="wz-media-h">
        <h3 id="wz-media-h">Photo and video · {{ items().length }}</h3>
        <sfl-game-album [media]="items()" />
        @if (items().length > 1) {
          <fieldset [disabled]="saving() || w.mediaLocked()">
            <legend class="k-label">
              Preview: what Home and Games show for this game
            </legend>
            <div class="choice">
              @for (m of items(); track m.id; let i = $index) {
                <label class="k-check">
                  <img
                    loading="lazy"
                    alt=""
                    [src]="url(m, 320)"
                  />
                  <input
                    type="radio"
                    name="review-cover"
                    [attr.aria-label]="m.caption || m.kind + ' ' + (i + 1)"
                    [checked]="cover() === m.id"
                    (change)="choose(m)"
                  />
                  @if (m.kind === 'video') {
                    <span
                      class="video"
                      aria-hidden="true"
                    >
                      ▶
                    </span>
                  }
                </label>
              }
            </div>
          </fieldset>
        }
        @if (error()) {
          <p
            class="k-callout"
            role="alert"
          >
            {{ error() }}
          </p>
        }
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

  /** In the order they were taken; a hidden one is not for visitors, so not here. */
  protected readonly items = signal<readonly MediaDTO[]>([]);
  protected readonly cover = computed(() => coverOf(this.items())?.id);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly url = mediaUrl;

  constructor() {
    effect(onCleanup => {
      const gameId = this.asked();
      if (!gameId) return;
      const sub = untracked(() =>
        this.media
          .find({
            gameId,
            all: true,
            status: 'published',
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

  protected choose(m: MediaDTO) {
    const before = this.items();
    // At once, so a refusal puts the mark back where it was
    this.items.set(before.map(x => ({ ...x, cover: x.id === m.id })));
    this.saving.set(true);
    this.error.set('');
    this.media
      .update(m.id, { cover: true })
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (result.ok) return;
        this.items.set(before);
        this.error.set(apiErrorMessage(result.error));
      });
  }
}
