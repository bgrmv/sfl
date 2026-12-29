import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  type CdkDragDrop,
  CdkDrag,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { coverOf, MediaService, mediaUrl } from '@entities/media';
import type { MediaDTO, MediaPatch } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT } from '@shared/ui/kit';
import { concatMap, map, Subject } from 'rxjs';

/** A player of the game as a button under a photo. */
export interface MarkedPlayer {
  id: string;
  label: string;
  nickname: string;
}

let strips = 0;

/**
 * The photos and videos of one game with their numbers (S15.24): dragged by the mouse or, after a
 * short hold, by a finger; the buttons do the same without dragging (WCAG 2.5.7). The chosen one is
 * edited under the strip: the preview, who is on it, the caption. Every change is saved at once.
 */
@Component({
  selector: 'sfl-game-media-strip',
  imports: [CdkDrag, CdkDropList, ...KIT],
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
    ol {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      min-width: 0;
      /* A long press drags, it does not open the menu of the picture */
      -webkit-touch-callout: none;
      user-select: none;
    }
    .tile {
      position: relative;
      display: block;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: #fff;
      cursor: grab;
    }
    .tile img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--sfl-radius);
      pointer-events: none;
    }
    .tile[aria-pressed='true'] {
      outline: 3px solid var(--sfl-accent);
      outline-offset: 1px;
    }
    .tile:focus-visible {
      outline: 3px solid var(--sfl-text);
      outline-offset: 1px;
    }
    .tile span {
      position: absolute;
      padding: 0 6px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 75%);
      font: 600 var(--sfl-fs-sm) / 1.5 var(--sfl-font-body);
    }
    .number {
      top: 4px;
      left: 4px;
    }
    .kind {
      right: 4px;
      bottom: 4px;
    }
    .tile .is-cover {
      top: 4px;
      right: 4px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .who {
      left: 4px;
      bottom: 4px;
    }
    .hidden img {
      opacity: 0.45;
    }
    .cdk-drag-preview {
      border-radius: var(--sfl-radius);
      box-shadow: 0 8px 24px rgb(0 0 0 / 45%);
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
    .cdk-drop-list-dragging li:not(.cdk-drag-placeholder) {
      transition: transform 0.2s ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .cdk-drop-list-dragging li:not(.cdk-drag-placeholder) {
        transition: none;
      }
    }
    .edit {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    h4 {
      margin: 0;
    }
  `,
  template: `
    @if (items().length) {
      <p class="k-hint">
        Drag a photo to its place, on a phone hold it first. Press it to mark
        who is on it. The one with a star is what Home, Games and the page of
        the game show first.
      </p>
      <ol
        cdkDropList
        cdkDropListOrientation="mixed"
        [cdkDropListDisabled]="locked()"
        (cdkDropListDropped)="drop($event)"
      >
        @for (m of items(); track m.id; let i = $index) {
          <li
            cdkDrag
            [cdkDragStartDelay]="HOLD"
            [class.hidden]="m.status === 'hidden'"
          >
            <button
              class="tile"
              type="button"
              [attr.aria-label]="name(m, i)"
              [attr.aria-pressed]="m === chosen()"
              (click)="chosenId.set(m.id)"
            >
              <img
                loading="lazy"
                alt=""
                draggable="false"
                [src]="url(m, 320)"
              />
              <span class="number">{{ i + 1 }}</span>
              @if (m.id === cover()) {
                <span class="is-cover">★</span>
              }
              @if (m.kind === 'video' || m.motion) {
                <span class="kind">{{ m.kind === 'video' ? '▶' : 'GIF' }}</span>
              }
              @if (m.playerIds.length) {
                <span class="who">👤 {{ m.playerIds.length }}</span>
              }
            </button>
          </li>
        }
      </ol>
      @if (ordered()) {
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="locked() || saving()"
            (click)="byTime()"
          >
            Order by time again
          </button>
        </div>
      }
    }
    @if (error()) {
      <p
        class="k-callout"
        role="alert"
      >
        {{ error() }}
      </p>
    }
    @if (chosen(); as m) {
      <section
        class="edit"
        [attr.aria-labelledby]="id + '-h'"
      >
        <h4 [id]="id + '-h'">{{ name(m, at()) }}</h4>
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="locked()"
            [attr.aria-disabled]="at() === 0 || null"
            (click)="move(at(), at() - 1)"
          >
            ← Earlier
          </button>
          <button
            sflBtn
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="locked()"
            [attr.aria-disabled]="at() === items().length - 1 || null"
            (click)="move(at(), at() + 1)"
          >
            Later →
          </button>
          @if (m.status === 'hidden') {
            <sfl-badge tone="muted">Hidden</sfl-badge>
          } @else {
            <button
              sflBtn
              size="sm"
              type="button"
              [variant]="m.id === cover() ? 'primary' : 'ghost'"
              [attr.aria-pressed]="m.id === cover()"
              [disabled]="locked()"
              (click)="choose(m)"
            >
              ★ Preview of the game
            </button>
          }
          <button
            sflBtn
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="locked()"
            (click)="takeOut(m)"
          >
            Take out of the game
          </button>
        </div>
        <div
          role="group"
          [attr.aria-labelledby]="id + '-who'"
        >
          <span
            class="k-label"
            [id]="id + '-who'"
          >
            Who is on it
          </span>
          <div class="k-row">
            @for (p of offered(); track p.id) {
              <button
                sflBtn
                size="sm"
                type="button"
                data-player
                [variant]="m.playerIds.includes(p.id) ? 'primary' : 'ghost'"
                [attr.aria-pressed]="m.playerIds.includes(p.id)"
                [disabled]="locked()"
                (click)="mark(m, p.id)"
              >
                {{ p.label }}
              </button>
            } @empty {
              <span class="k-muted k-small">The game has no players yet.</span>
            }
          </div>
        </div>
        <div class="k-field">
          <label [for]="id + '-caption'">Caption, if it needs one</label>
          <input
            class="k-input"
            type="text"
            maxlength="200"
            autocomplete="off"
            [id]="id + '-caption'"
            [value]="m.caption"
            [disabled]="locked()"
            (change)="caption(m, $any($event.target).value.trim())"
          />
        </div>
      </section>
    }
  `,
})
export class GameMediaStripComponent {
  private readonly media = inject(MediaService);
  private readonly say = inject(LiveAnnouncer);
  private readonly notify = injectNotifier();

  readonly gameId = input.required<string>();
  /** The album of the game as the server gives it. */
  readonly items = model.required<readonly MediaDTO[]>();
  /** Who played the game: nobody else is offered. */
  readonly squad = input<readonly MarkedPlayer[]>([]);
  /** The name of a marked person who is not in the squad. */
  readonly nameOf = input<(id: string) => string>(() => 'Player');
  readonly locked = input(false);

  protected readonly id = `media-strip-${++strips}`;
  /** Without the hold a finger could not scroll the page over the photos. */
  protected readonly HOLD = { touch: 250, mouse: 0 };
  protected readonly url = mediaUrl;
  protected readonly error = signal('');
  protected readonly chosenId = signal<string | null>(null);
  protected readonly at = computed(() =>
    Math.max(
      0,
      this.items().findIndex(m => m.id === this.chosenId()),
    ),
  );
  protected readonly chosen = computed(() => this.items()[this.at()] ?? null);
  protected readonly cover = computed(
    () => coverOf(this.items().filter(m => m.status !== 'hidden'))?.id,
  );
  protected readonly ordered = computed(() => this.items().some(m => m.place));

  /** Two of one name are told apart by the nickname; a mark keeps the person, not the name. */
  protected readonly offered = computed(() => {
    const squad = this.squad();
    const guests = (this.chosen()?.playerIds ?? [])
      .filter(id => !squad.some(p => p.id === id))
      .map(id => ({ id, label: this.nameOf()(id), nickname: '' }));
    const all = [...squad, ...guests];
    return all.map(p => ({
      id: p.id,
      label:
        p.nickname && all.some(x => x.id !== p.id && x.label === p.label)
          ? `${p.label} (${p.nickname})`
          : p.label,
    }));
  });

  protected name(m: MediaDTO, i: number) {
    const kind = m.kind === 'video' ? 'Video' : 'Photo';
    return `${kind} ${i + 1}${m.caption ? `, ${m.caption}` : ''}`;
  }

  protected drop({ previousIndex, currentIndex }: CdkDragDrop<unknown>) {
    this.move(previousIndex, currentIndex);
  }

  protected move(from: number, to: number) {
    const list = [...this.items()];
    if (from === to || !list[from] || !list[to]) return;
    const { id, kind } = list[from];
    this.was ??= list.map(m => m.id);
    moveItemInArray(list, from, to);
    this.items.set(list.map((m, i) => ({ ...m, place: i + 1 })));
    this.chosenId.set(id);
    void this.say.announce(`The ${kind} is ${to + 1} of ${list.length} now`);
    this.saveOrder();
  }

  protected byTime() {
    this.saving.set(true);
    const was = this.items().map(m => m.id);
    this.send(was, null);
  }

  /** The order the server has, while the one on the screen is not saved yet. */
  private was: string[] | null = null;
  protected readonly saving = signal(false);

  /** One request at a time: what was moved meanwhile goes with the next one. */
  private saveOrder() {
    if (this.saving() || !this.was) return;
    this.saving.set(true);
    const was = this.was;
    this.was = null;
    this.send(
      was,
      this.items().map(m => m.id),
    );
  }

  private send(was: string[], ids: string[] | null) {
    const gameId = this.gameId();
    this.error.set('');
    this.media
      .order({ gameId, was, ids })
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (gameId !== this.gameId()) return;
        if (!result.ok) {
          this.was = null;
          return this.reload(
            result.error.status === 409
              ? 'Somebody changed the album meanwhile. This is how it is now: put it in order again.'
              : apiErrorMessage(result.error),
          );
        }
        if (!this.was) return this.items.set(result.value);
        // Moved again while this one was on the way
        this.was = result.value.map(m => m.id);
        this.saveOrder();
      });
  }

  private reload(why: string) {
    const gameId = this.gameId();
    this.error.set(why);
    this.media
      .find({ gameId, all: true, sort: 'old', limit: 200 })
      .pipe(toResult())
      .subscribe(result => {
        if (result.ok && gameId === this.gameId()) this.items.set(result.value);
      });
  }

  /** One preview in a game: the server takes the mark off the one before. */
  protected choose(m: MediaDTO) {
    if (m.cover) return;
    this.items.update(list => list.map(x => ({ ...x, cover: x.id === m.id })));
    this.changes.next([m.id, { cover: true }]);
  }

  protected mark(m: MediaDTO, id: string) {
    const playerIds = m.playerIds.includes(id)
      ? m.playerIds.filter(x => x !== id)
      : [...m.playerIds, id];
    this.items.update(list =>
      list.map(x => (x.id === m.id ? { ...x, playerIds } : x)),
    );
    this.changes.next([m.id, { playerIds }]);
  }

  protected caption(m: MediaDTO, caption: string) {
    this.items.update(list =>
      list.map(x => (x.id === m.id ? { ...x, caption } : x)),
    );
    this.changes.next([m.id, { caption }]);
  }

  protected takeOut(m: MediaDTO) {
    this.items.update(list => list.filter(x => x.id !== m.id));
    this.changes.next([m.id, { gameId: null }]);
  }

  /** Shown at once and sent one after another, so quick marks do not overtake each other. */
  private readonly changes = new Subject<[id: string, input: MediaPatch]>();

  constructor() {
    this.changes
      .pipe(
        concatMap(([id, input]) =>
          this.media.update(id, input).pipe(
            toResult(),
            map(result => ({ input, result })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ input, result }) => {
        if (!result.ok) return this.reload(apiErrorMessage(result.error));
        if (input.gameId === null) {
          this.notify.success('Taken out: it stays in the album of the season');
        }
      });
  }
}
