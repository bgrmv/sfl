import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  type CdkDragDrop,
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  coverOf,
  isVideoFile,
  type MediaNames,
  MediaService,
  mediaTags,
  mediaUrl,
  MediaViewerComponent,
  MovingPreviewComponent,
} from '@entities/media';
import { PLAYER_FILTERS } from '@entities/player';
import { TagsService } from '@entities/tag';
import { MOTION_MAX_BYTES } from '@sfl/schemas';
import type { MediaDTO, MediaPatch, TagDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  FeatureService,
  KIT,
  type SelectFilterState,
  type SelectOption,
} from '@shared/ui/kit';
import { concatMap, lastValueFrom, map, type Observable, Subject } from 'rxjs';
import { PROBLEMS } from '../lib/video-compress/problems';
import { VideoCompressor } from '../lib/video-compress/video-compressor';
import { injectSaveOriginal } from '../model/save-original';
import { TagInputComponent } from './tag-input.component';

/** A player of the game as a button under a photo. */
export interface MarkedPlayer {
  id: string;
  label: string;
  nickname: string;
}

let strips = 0;

/**
 * The photos and videos of one game with their numbers (S15.24): dragged by the three lines under
 * them, by the mouse also by the photo itself; the buttons do the same without dragging (WCAG 2.5.7).
 * The chosen one is edited under the strip: the preview, who is on it, the tags, the text under it.
 * Every change is saved at once.
 */
@Component({
  selector: 'sfl-game-media-strip',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    MediaViewerComponent,
    MovingPreviewComponent,
    TagInputComponent,
    ...KIT,
  ],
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
      user-select: none;
    }
    .under {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
    }
    .grip {
      flex: 1;
      display: grid;
      place-items: center;
      height: 28px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
      cursor: grab;
    }
    @media (hover: hover) {
      .grip:hover {
        color: var(--sfl-text);
      }
    }
    @media (pointer: coarse) {
      .grip {
        height: 40px;
      }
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
    .tile .is-hidden {
      inset: auto 4px 32px auto;
    }
    .hidden img {
      opacity: 0.45;
    }
    sfl-moving-preview {
      overflow: hidden;
      border-radius: var(--sfl-radius);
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
    .others {
      margin-top: 8px;
    }
  `,
  template: `
    @if (items().length) {
      @if (orderly()) {
        <p class="k-hint">
          They stand by time until you move them: take a photo by the three
          lines and drag it. Press it to mark who is on it and to put tags. The
          one with a star is what Home, Games and the page of the game show
          first.
        </p>
      }
      <ol
        cdkDropList
        cdkDropListOrientation="mixed"
        [cdkDropListDisabled]="locked() || !orderly()"
        (cdkDropListDropped)="drop($event)"
      >
        @for (m of items(); track m.id; let i = $index) {
          <li
            cdkDrag
            [class.hidden]="m.status === 'hidden'"
          >
            <button
              class="tile"
              type="button"
              cdkDragHandle
              [cdkDragHandleDisabled]="TOUCH"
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
              @if (m.motion) {
                <sfl-moving-preview [media]="m" />
              }
              <span class="number">{{ i + 1 }}</span>
              @if (gameId() && m.id === cover()) {
                <span class="is-cover">★</span>
              }
              @if (m.status === 'hidden') {
                <span class="is-hidden">Hidden</span>
              }
              @if (m.kind === 'video' || m.motion) {
                <span class="kind">{{ m.kind === 'video' ? '▶' : 'GIF' }}</span>
              }
              @if (m.playerIds.length) {
                <span class="who">👤 {{ m.playerIds.length }}</span>
              }
            </button>
            <div class="under">
              @if (archive()) {
                <input
                  type="checkbox"
                  class="k-box"
                  [attr.aria-label]="'Choose ' + name(m, i)"
                  [checked]="picked().has(m.id)"
                  (change)="pick.emit(m.id)"
                />
              }
              @if (orderly()) {
                <span
                  cdkDragHandle
                  class="grip"
                  aria-hidden="true"
                >
                  <sfl-icon name="menu" />
                </span>
              }
            </div>
          </li>
        }
      </ol>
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
          @if (archive()) {
            <button
              sflBtn
              size="sm"
              type="button"
              (click)="large.set(at())"
            >
              {{ m.kind === 'video' ? 'Play' : 'Open large' }}
            </button>
          }
          @if (orderly()) {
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
          }
          @if (m.status === 'hidden') {
            <sfl-badge tone="muted">Hidden</sfl-badge>
          } @else if (gameId()) {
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
          @if (gameId()) {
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
          }
          @if (archive()) {
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="locked()"
              (click)="show(m, m.status === 'hidden' ? 'published' : 'hidden')"
            >
              {{ m.status === 'hidden' ? 'Publish' : 'Hide' }}
            </button>
            @if (m.source === 'upload') {
              <button
                sflBtn
                variant="ghost"
                size="sm"
                type="button"
                (click)="original(m)"
              >
                Download the original
              </button>
            }
          }
        </div>
        @if (isFile(m)) {
          <div
            class="k-row"
            data-motion
          >
            @if (m.motion) {
              <span class="k-hint">
                It has a moving preview: point at the picture above, or tap it,
                to see it again. Visitors see it move when the video is the
                preview of the game.
              </span>
            } @else {
              <span class="k-hint">
                No moving preview: visitors see a still picture.
              </span>
              @if (canMake()) {
                <button
                  sflBtn
                  variant="ghost"
                  size="sm"
                  type="button"
                  [disabled]="locked() || !!making()"
                  (click)="makeMotion(m)"
                >
                  {{ making() === m.id ? 'Making…' : 'Make a moving preview' }}
                </button>
              }
            }
          </div>
        }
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
            }
          </div>
          <sfl-select
            class="others"
            [label]="squad().length ? 'Somebody else' : 'Who is on it'"
            [placeholder]="
              squad().length
                ? 'Somebody who did not play: find by name'
                : 'Find by name'
            "
            [options]="others()"
            [filters]="FILTERS"
            [(filterState)]="whoFilter"
            [multiple]="true"
            [values]="guests()"
            [disabled]="locked()"
            (valuesChange)="setGuests(m, $event)"
          />
        </div>
        @let own = ownTags(m);
        @if (own.length) {
          <p
            class="k-hint"
            data-own-tags
          >
            Tags it has by itself:
            @for (x of own; track x.label) {
              <b>#{{ x.label }}</b>
              {{ ' ' }}
            }
          </p>
        }
        @if (canTag()) {
          <sfl-tag-input
            [known]="known()"
            [labels]="tagsOf(m)"
            [disabled]="locked() || !tagsLoaded()"
            (labelsChange)="tag(m, $event)"
          />
        }
        <div class="k-field">
          <label [for]="id + '-caption'">
            What is on it, if the players and the tags do not say
          </label>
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
          <span class="k-hint">
            Read aloud to who does not see the photo, and shown while it loads.
          </span>
        </div>
      </section>
    }
    @if (large() !== null) {
      <sfl-media-viewer
        [items]="items()"
        [start]="large()!"
        [people]="links()"
        [tags]="tagLinks()"
        (closed)="large.set(null)"
      />
    }
  `,
})
export class GameMediaStripComponent {
  private readonly media = inject(MediaService);
  private readonly say = inject(LiveAnnouncer);
  private readonly notify = injectNotifier();

  /** Empty: photos of a day or a season, they have no order and no preview (S15.32). */
  readonly gameId = input.required<string>();
  /** The album of the game as the server gives it. */
  readonly items = model.required<readonly MediaDTO[]>();
  /** Who played the game: a button for each. */
  readonly squad = input<readonly MarkedPlayer[]>([]);
  /** Everybody of the league: found by name. */
  readonly everybody = input<readonly SelectOption[]>([]);
  /** The name of a marked person who is not in the lists. */
  readonly nameOf = input<(id: string) => string>(() => 'Player');
  readonly locked = input(false);
  /** The page of the archive (S15.32): files are chosen, looked at, hidden and downloaded here. */
  readonly archive = input(false);
  /** The chosen ones, for the actions with many at once. */
  readonly picked = input<ReadonlySet<string>>(new Set());
  readonly pick = output<string>();
  /** The file to begin with. */
  readonly start = input<string | null>(null);
  /** There is more in the album than here: its order cannot be sent. */
  readonly partial = input(false);
  /** A change was refused and the list here may be wrong: without a game its owner reads it again. */
  readonly stale = output();

  protected readonly orderly = computed(
    () => !!this.gameId() && !this.partial(),
  );
  protected readonly large = signal<number | null>(null);
  private readonly saveFile = injectSaveOriginal();

  protected readonly id = `media-strip-${++strips}`;
  protected readonly FILTERS = PLAYER_FILTERS;
  /** Who played lately; everybody of the league when the chip is off, as in the draft. */
  protected readonly whoFilter = signal<SelectFilterState>({
    active: { on: true, op: 'is' },
  });
  /** A finger on a photo scrolls the page, so it drags only by the three lines. */
  protected readonly TOUCH =
    !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  protected readonly url = mediaUrl;
  protected readonly isFile = isVideoFile;
  protected readonly error = signal('');
  protected readonly chosenId = linkedSignal<string | null>(() => this.start());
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

  /** Who is on the photos, for the large view. */
  protected readonly links = computed<MediaNames>(
    () =>
      new Map(
        this.items()
          .flatMap(m => m.playerIds)
          .map(id => {
            const label = this.nameOf()(id);
            const letters = label
              .split(' ')
              .map(word => word[0])
              .slice(0, 2)
              .join('');
            return [id, { label, letters, link: ['/players', id] }];
          }),
      ),
  );

  protected readonly tagLinks = computed<MediaNames>(
    () =>
      new Map(
        this.known().map(t => [
          t.id,
          { label: t.label, link: ['/tags', t.slug] },
        ]),
      ),
  );

  /** Two of one name are told apart by the nickname; a mark keeps the person, not the name. */
  protected readonly offered = computed(() => {
    const all = this.squad();
    return all.map(p => ({
      id: p.id,
      label:
        p.nickname && all.some(x => x.id !== p.id && x.label === p.label)
          ? `${p.label} (${p.nickname})`
          : p.label,
    }));
  });

  private readonly squadIds = computed(
    () => new Set(this.squad().map(p => p.id)),
  );
  protected readonly guests = computed(() =>
    (this.chosen()?.playerIds ?? []).filter(id => !this.squadIds().has(id)),
  );
  protected readonly others = computed<SelectOption[]>(() => {
    const others = this.everybody().filter(o => !this.squadIds().has(o.id));
    const known = new Set(others.map(o => o.id));
    const lost = this.guests().filter(id => !known.has(id));
    return [...others, ...lost.map(id => ({ id, label: this.nameOf()(id) }))];
  });

  // ---- the tags
  private readonly tagsApi = inject(TagsService);
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);
  protected readonly canTag = computed(
    () =>
      this.features.isOn('FF_ADMIN_PAGE_TAGS') && this.auth.can('tags.manage'),
  );
  protected readonly known = signal<readonly TagDTO[]>([]);
  /** Without the list the tags put would look removed: nothing is saved then. */
  protected readonly tagsLoaded = signal(false);
  /** What is on the screen and not saved yet, by the id of the photo. */
  private readonly drafts = signal<Record<string, string[] | undefined>>({});

  protected readonly ownTags = mediaTags;

  protected tagsOf(m: MediaDTO): string[] {
    const byId = new Map(this.known().map(t => [t.id, t.label]));
    return this.drafts()[m.id] ?? m.tagIds.flatMap(id => byId.get(id) ?? []);
  }

  protected tag(m: MediaDTO, labels: string[]) {
    this.drafts.update(old => ({ ...old, [m.id]: labels }));
    this.tagging.next([m.id, labels]);
  }

  private tagged(id: string, labels: string[], tags: TagDTO[]) {
    const fresh = new Set(tags.map(t => t.id));
    this.known.update(list => [...list.filter(t => !fresh.has(t.id)), ...tags]);
    this.items.update(list =>
      list.map(x => (x.id === id ? { ...x, tagIds: [...fresh] } : x)),
    );
    this.saved(id, labels);
  }

  /** A newer list of the same photo stays on the screen until its own answer. */
  private saved(id: string, labels: string[]) {
    if (this.drafts()[id] !== labels) return;
    this.drafts.update(old => ({ ...old, [id]: undefined }));
  }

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

  /** The order the server has, while the one on the screen is not saved yet. */
  private was: string[] | null = null;
  private saving = false;

  /** One request at a time: what was moved meanwhile goes with the next one. */
  private saveOrder() {
    if (this.saving || !this.was) return;
    this.saving = true;
    const was = this.was;
    this.was = null;
    this.send(
      was,
      this.items().map(m => m.id),
    );
  }

  private send(was: string[], ids: string[]) {
    const gameId = this.gameId();
    this.error.set('');
    this.media
      .order({ gameId, was, ids })
      .pipe(toResult())
      .subscribe(result => {
        this.saving = false;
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
    if (!gameId) return this.stale.emit();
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
    this.setPlayers(m, playerIds);
  }

  protected setGuests(m: MediaDTO, guests: readonly string[]) {
    const played = m.playerIds.filter(id => this.squadIds().has(id));
    this.setPlayers(m, [...played, ...guests]);
  }

  private setPlayers(m: MediaDTO, playerIds: string[]) {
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

  // ---- the moving preview of a video that came without one (S15.28)
  private readonly compressor = inject(VideoCompressor);
  private readonly destroyed = inject(DestroyRef);
  protected readonly canMake = computed(() =>
    this.features.isOn('FF_ADMIN_MEDIA_COMPRESS'),
  );
  /** The id of the video whose preview is being made. */
  protected readonly making = signal<string | null>(null);

  protected async makeMotion({ id }: MediaDTO) {
    if (this.making()) return;
    this.making.set(id);
    this.error.set('');
    const problem = await this.motionProblem(id);
    this.making.set(null);
    if (problem) this.error.set(`No moving preview: ${problem}`);
  }

  /** The file comes back from the site and this browser cuts the preview: the server has no ffmpeg. */
  private async motionProblem(id: string): Promise<string | null> {
    const file = await this.last(this.media.original(id).pipe(toResult()));
    if (!file) return null;
    if (!file.ok) return apiErrorMessage(file.error);
    const made = await this.last(this.compressor.run(file.value, 'never'));
    if (!made || 'share' in made) return null;
    if ('problem' in made) return PROBLEMS[made.problem];
    const { motion } = made.done;
    if (!motion) return 'this browser cannot write it: try Chrome or Edge';
    if (motion.size > MOTION_MAX_BYTES) {
      return `it came out over ${MOTION_MAX_BYTES / 1024 / 1024} MB`;
    }
    const saved = await this.last(
      this.media.addMotion(id, motion).pipe(toResult()),
    );
    if (!saved) return null;
    if (!saved.ok) return apiErrorMessage(saved.error);
    this.items.update(list =>
      list.map(x => (x.id === id ? { ...x, motion: true } : x)),
    );
    this.notify.success('The moving preview is ready');
    return null;
  }

  /** `null`: the page was left meanwhile. */
  private last<T>(steps: Observable<T>): Promise<T | null> {
    return lastValueFrom(steps.pipe(takeUntilDestroyed(this.destroyed)), {
      defaultValue: null,
    });
  }

  protected show(m: MediaDTO, status: MediaDTO['status']) {
    this.items.update(list =>
      list.map(x => (x.id === m.id ? { ...x, status } : x)),
    );
    this.changes.next([m.id, { status }]);
  }

  /** By a request with the token: the address of the original opens nothing by itself. */
  protected original(m: MediaDTO) {
    this.saveFile(m.id, why => this.error.set(why));
  }

  protected takeOut(m: MediaDTO) {
    this.items.update(list => list.filter(x => x.id !== m.id));
    this.changes.next([m.id, { gameId: null }]);
  }

  /** Shown at once and sent one after another, so quick marks do not overtake each other. */
  private readonly changes = new Subject<[id: string, input: MediaPatch]>();
  private readonly tagging = new Subject<[id: string, labels: string[]]>();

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
    this.tagging
      .pipe(
        concatMap(([id, labels]) =>
          this.tagsApi.put('media', id, labels).pipe(
            toResult(),
            map(result => ({ id, labels, result })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ id, labels, result }) => {
        if (result.ok) return this.tagged(id, labels, result.value);
        this.error.set(apiErrorMessage(result.error));
        this.saved(id, labels);
      });
    effect(onCleanup => {
      if (!this.canTag()) return;
      const sub = this.tagsApi
        .list()
        .pipe(toResult())
        .subscribe(result => {
          if (!result.ok) return this.error.set(apiErrorMessage(result.error));
          this.known.set(result.value);
          this.tagsLoaded.set(true);
        });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
