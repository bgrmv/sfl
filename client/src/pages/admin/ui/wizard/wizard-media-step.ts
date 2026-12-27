import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MediaService, mediaUrl } from '@entities/media';
import { MediaUploadComponent } from '../media-upload.component';
import type { MediaDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT, type SelectOption } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * Step «Media» (S15.8): photos and videos of the game, with who is on them. Optional. They are kept
 * apart from the game, so its version and confirmations do not change; until the game is published
 * nobody outside the staff sees them.
 */
@Component({
  selector: 'sfl-wizard-media-step',
  imports: [MediaUploadComponent, ...KIT],
  providers: [MediaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .item {
      align-items: flex-start;
    }
    .item img {
      width: 120px;
      height: 90px;
      object-fit: cover;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .marks {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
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
        [fields]="fields()"
        [disabled]="w.locked()"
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
        <h3 class="k-label">In this game · {{ items().length }}</h3>
        <ul class="k-list">
          @for (m of items(); track m.id; let i = $index) {
            <li class="item">
              <img
                loading="lazy"
                [src]="url(m, 320)"
                [alt]="m.caption || name(m, i)"
              />
              <div class="marks k-grow">
                <input
                  class="k-input"
                  type="text"
                  maxlength="200"
                  placeholder="Caption"
                  [attr.aria-label]="'Caption, ' + name(m, i)"
                  [value]="m.caption"
                  [disabled]="saving() === m.id"
                  (change)="
                    change(m, { caption: $any($event.target).value.trim() })
                  "
                />
                @if (m.playerIds.length) {
                  <div class="k-row">
                    @for (id of m.playerIds; track id) {
                      <button
                        sflBtn
                        variant="ghost"
                        size="sm"
                        type="button"
                        [disabled]="saving() === m.id"
                        [attr.aria-label]="'Take ' + w.nameOf(id) + ' off'"
                        (click)="
                          change(m, { playerIds: without(m.playerIds, id) })
                        "
                      >
                        <sfl-person-name
                          [of]="id"
                          [text]="w.nameOf(id)"
                        />
                        &ngsp;×
                      </button>
                    }
                  </div>
                }
                <sfl-select
                  placeholder="Who is here"
                  [label]="'Add a player, ' + name(m, i)"
                  [options]="others(m)"
                  [value]="null"
                  [disabled]="saving() === m.id || w.locked()"
                  (valueChange)="mark(m, $event)"
                />
              </div>
              <button
                sflBtn
                variant="ghost"
                size="sm"
                type="button"
                [disabled]="saving() === m.id"
                [attr.aria-label]="'Take out of the game, ' + name(m, i)"
                (click)="takeOut(m)"
              >
                Take out
              </button>
            </li>
          } @empty {
            <li class="k-muted">No photos yet.</li>
          }
        </ul>
      }
    }
  `,
})
export class WizardMediaStepComponent {
  protected readonly w = inject(WizardState);
  private readonly media = inject(MediaService);
  private readonly notify = injectNotifier();

  protected readonly items = signal<readonly MediaDTO[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly fields = computed(() => ({
    gameId: this.w.store.gameId() ?? undefined,
  }));
  /** Who played the game: nobody else is offered. */
  private readonly squad = computed<SelectOption[]>(() =>
    this.w.rows().map(r => ({
      id: r.playerId,
      label: this.w.nameOf(r.playerId),
      person: r.playerId,
    })),
  );
  protected readonly url = mediaUrl;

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

  private show(items: readonly MediaDTO[]) {
    this.items.set(items);
    this.w.mediaCount.set(items.length);
  }

  protected name(m: MediaDTO, i: number) {
    return `${m.kind} ${i + 1}`;
  }

  protected others(m: MediaDTO) {
    return this.squad().filter(o => !m.playerIds.includes(o.id));
  }

  protected without(ids: readonly string[], id: string) {
    return ids.filter(x => x !== id);
  }

  protected add(m: MediaDTO) {
    const gameId = this.w.store.gameId();
    if (m.gameId === gameId) {
      return this.show([...this.items().filter(x => x.id !== m.id), m]);
    }
    // The file was in the album already: without a game it comes here, from another game it does not
    if (m.gameId) {
      return this.error.set(
        'This photo belongs to another game: change it in Photo and video',
      );
    }
    this.change(m, { gameId }, updated =>
      this.show([...this.items(), updated]),
    );
  }

  protected mark(m: MediaDTO, id: string | null) {
    if (id) this.change(m, { playerIds: [...m.playerIds, id] });
  }

  protected takeOut(m: MediaDTO) {
    this.change(m, { gameId: null }, () => {
      this.show(this.items().filter(x => x.id !== m.id));
      this.notify.success('Taken out: it stays in the album of the season');
    });
  }

  protected change(
    m: MediaDTO,
    input: Parameters<MediaService['update']>[1],
    done: (updated: MediaDTO) => void = updated =>
      this.show(this.items().map(x => (x.id === updated.id ? updated : x))),
  ) {
    this.saving.set(m.id);
    this.error.set('');
    this.media
      .update(m.id, input)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(null);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        done(result.value);
      });
  }
}
