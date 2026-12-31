import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { byPlace, durationText, MediaService } from '@entities/media';
import { GameMediaStripComponent } from '../game-media-strip.component';
import { MediaUploadComponent } from '../media-upload.component';
import { gameTags } from '@sfl/domain';
import { type MediaDTO, VIDEO_GAME_SECONDS } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * Step «Media» (S15.8): photos and videos of the game, with who is on them. Optional. They are kept
 * apart from the game, so its version and confirmations do not change; until the game is published
 * nobody outside the staff sees them.
 */
@Component({
  selector: 'sfl-wizard-media-step',
  imports: [GameMediaStripComponent, MediaUploadComponent, ...KIT],
  providers: [MediaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <p class="k-hint">
      Optional. Visitors see the photos once the game is published. Adding them
      does not touch the confirmations.
    </p>
    @if (!w.store.gameId()) {
      <sfl-state
        title="The game is not saved yet"
        text="Photos are kept with a saved game."
      >
        <button
          sflBtn
          type="button"
          [disabled]="w.locked()"
          (click)="w.store.updateGame()"
        >
          Save the game
        </button>
      </sfl-state>
    } @else {
      <sfl-media-upload
        [class.k-changeable]="w.published() && !w.mediaLocked()"
        [fields]="fields()"
        [tags]="tags()"
        [disabled]="w.mediaLocked()"
        (added)="add($event)"
      />
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else {
        <h3 class="k-label">
          In this game · {{ items().length }}
          @if (minutes(); as text) {
            · {{ text }} of video
          }
        </h3>
        @if (tooLong()) {
          <p
            class="k-callout"
            role="status"
          >
            More than {{ allowed }} minutes of video in one game. It is allowed,
            but the disk was counted for {{ allowed }}.
          </p>
        }
        <sfl-game-media-strip
          [gameId]="w.store.gameId()!"
          [items]="items()"
          [squad]="w.squadToMark()"
          [everybody]="w.everybodyToMark()"
          [nameOf]="nameOf"
          [locked]="w.mediaLocked()"
          (itemsChange)="show($event)"
        />
      }
    }
  `,
})
export class WizardMediaStepComponent {
  protected readonly w = inject(WizardState);
  private readonly media = inject(MediaService);

  protected readonly items = signal<readonly MediaDTO[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly fields = computed(() => ({
    gameId: this.w.store.gameId() ?? undefined,
  }));
  protected readonly tags = computed(() => {
    const { season, number } = this.w.game();
    return gameTags(season, number).map(t => t.label);
  });
  protected readonly nameOf = (id: string) => this.w.nameOf(id);

  /** The videos that lie on the server; those of YouTube take no place. */
  private readonly seconds = computed(() =>
    this.items().reduce((sum, m) => sum + (m.duration ?? 0), 0),
  );
  protected readonly minutes = computed(() =>
    durationText({ duration: this.seconds() }),
  );
  protected readonly allowed = VIDEO_GAME_SECONDS / 60;
  protected readonly tooLong = computed(
    () => this.seconds() > VIDEO_GAME_SECONDS,
  );

  constructor() {
    effect(onCleanup => {
      const gameId = this.w.store.gameId();
      if (!gameId) return;
      const sub = untracked(() => this.load(gameId));
      onCleanup(() => sub.unsubscribe());
    });
  }

  private load(gameId: string) {
    this.loading.set(true);
    return this.media
      .find({ gameId, all: true, sort: 'old', limit: 200 })
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(result.value);
      });
  }

  protected show(items: readonly MediaDTO[]) {
    this.items.set(items);
    this.w.mediaCount.set(items.length);
  }

  protected add(m: MediaDTO) {
    const gameId = this.w.store.gameId();
    if (m.gameId === gameId) {
      return this.show(
        byPlace([...this.items().filter(x => x.id !== m.id), m]),
      );
    }
    // The file was in the album already: without a game it comes here, from another game it does not
    if (m.gameId) {
      return this.error.set(
        'This photo belongs to another game: change it in Photo and video',
      );
    }
    this.media
      .update(m.id, { gameId })
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(byPlace([...this.items(), result.value]));
      });
  }
}
