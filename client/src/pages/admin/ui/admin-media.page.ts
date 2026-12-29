import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { GameService, GamesStore } from '@entities/game';
import {
  byPlace,
  durationText,
  type MediaFilter,
  MediaService,
  mediaTag,
  mediaUrl,
} from '@entities/media';
import {
  gamesToActivity,
  offeredPlayers,
  playerOptions,
  PlayersService,
  PlayersStore,
  adminNameOf,
  adminNickname,
} from '@entities/player';
import { TagsService } from '@entities/tag';
import {
  GameMediaStripComponent,
  type MarkedPlayer,
} from './game-media-strip.component';
import { MediaUploadComponent } from './media-upload.component';
import { TagInputComponent } from './tag-input.component';
import {
  FIRST_SEASON,
  gameTag,
  leagueActivity,
  parseTagList,
  readGameTag,
  seasonLabel,
  seasonOf,
} from '@sfl/domain';
import {
  type ApiResult,
  MEDIA_BULK_MAX,
  MEDIA_WARN_BYTES,
  type MediaDTO,
  type MediaInput,
  type MediaSummary,
  type TagDTO,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { ConfirmDialogComponent } from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT, type SelectOption } from '@shared/ui/kit';
import { concatMap, from, last, of, switchMap } from 'rxjs';
import {
  type BulkChoice,
  bulkInput,
  EMPTY_BULK,
  hasChoice,
  space,
} from '../model/media-bulk';

const PAGE = 60;
const QUEUES = ['All', 'Untagged', 'Hidden'] as const;
type Queue = (typeof QUEUES)[number];

/**
 * Photos and videos of the league (S10.19, S15.10): many files at once, and marks for many photos at
 * once. A photo of a game that is not published, and a hidden one, are seen only here.
 */
@Component({
  selector: 'sfl-admin-media-page',
  imports: [
    GameMediaStripComponent,
    MediaUploadComponent,
    TagInputComponent,
    ...KIT,
  ],
  providers: [
    MediaService,
    GameService,
    GamesStore,
    PlayersService,
    PlayersStore,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .thumb {
      width: 96px;
      height: 72px;
      object-fit: cover;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .fields {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    }
    .find {
      align-items: end;
      max-width: 560px;
    }
    .bulk {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
    }
    .item input[type='checkbox'] {
      width: 24px;
      height: 24px;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_MEDIA'"
    >
      <sfl-page-head
        title="Photo and video"
        lead="Add many files at once, then mark them together: the season, the game, the players, the tags."
      />
      @if (summary(); as s) {
        <p class="k-small k-muted">
          {{ s.total }} files · {{ s.published }} published ·
          {{ s.hidden }} hidden · {{ s.untagged }} without tags ·
          {{ space(s.bytes) }} of {{ space(s.limit) }} on the disk
        </p>
        @if (s.bytes >= warnFrom) {
          <p
            class="k-callout"
            role="status"
          >
            Photos and videos take over {{ space(warnFrom) }}. It is time to
            decide on a larger disk or a storage in the cloud.
          </p>
        }
      }
      <sfl-card
        flag="FF_ADMIN_PAGE_MEDIA"
        title="Add"
      >
        <div class="fields">
          <div class="k-field">
            <label for="media-season">Season</label>
            <select
              id="media-season"
              class="k-select"
              (change)="pickSeason($any($event.target).value)"
            >
              <option value="">By the date of the photo</option>
              @for (y of seasons; track y) {
                <option [value]="y">{{ seasonName(y) }}</option>
              }
            </select>
          </div>
          <div class="k-field">
            <label for="media-game">Game</label>
            <select
              id="media-game"
              class="k-select"
              [disabled]="!season()"
              (change)="pickGame($any($event.target).value)"
            >
              <option value="">No game</option>
              @for (g of games(); track g.id) {
                <option
                  [value]="g.id"
                  [selected]="g.id === gameId()"
                >
                  Game {{ g.number }}
                </option>
              }
            </select>
          </div>
          <label class="k-row">
            <input
              type="checkbox"
              [checked]="hidden()"
              (change)="hidden.set($any($event.target).checked)"
            />
            Keep hidden until I mark them
          </label>
        </div>
        <sfl-media-upload
          [fields]="fields()"
          [tag]="tag()"
          (added)="onAdded($event)"
        />
        @if (gameId() && album().length) {
          <h3 class="k-label">In this game · {{ album().length }}</h3>
          <sfl-game-media-strip
            [gameId]="gameId()"
            [squad]="squadToMark()"
            [everybody]="everybody()"
            [nameOf]="nameOf"
            [items]="album()"
            (itemsChange)="reordered($event)"
          />
        }
      </sfl-card>

      <sfl-card
        flag="FF_ADMIN_PAGE_MEDIA"
        title="Files"
      >
        <sfl-segmented
          label="Show"
          [options]="queues"
          [value]="queue()"
          (changed)="pickQueue($event)"
        />
        <form
          class="k-row find"
          role="search"
          (submit)="$event.preventDefault(); findByTag()"
        >
          <div class="k-field k-grow">
            <label for="media-find">Find by season and game</label>
            <input
              id="media-find"
              class="k-input"
              type="text"
              autocomplete="off"
              placeholder="26-27 43, 26-27 or 43"
              aria-describedby="media-find-hint"
              [attr.aria-invalid]="notTag()"
              [value]="wanted()"
              (input)="wanted.set($any($event.target).value); notTag.set(false)"
            />
          </div>
          <button
            sflBtn
            type="submit"
          >
            Find
          </button>
          @if (sought()) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              (click)="wanted.set(''); findByTag()"
            >
              Show all
            </button>
          }
        </form>
        <p
          id="media-find-hint"
          class="k-hint"
          role="status"
        >
          @if (notTag()) {
            Write a season, a game or both: 26-27 43.
          } @else if (sought()) {
            Shown: {{ soughtName() }}
          }
        </p>
        @if (chosen().size) {
          <section
            class="bulk"
            aria-label="The chosen files"
          >
            <b role="status">{{ chosen().size }} chosen</b>
            <div class="fields">
              <div class="k-field">
                <label for="bulk-season">Season</label>
                <select
                  id="bulk-season"
                  class="k-select"
                  (change)="
                    choose({
                      season: $any($event.target).value,
                      game: 'keep',
                    })
                  "
                >
                  <option
                    value="keep"
                    [selected]="bulk().season === 'keep'"
                  >
                    Do not change
                  </option>
                  <option value="unknown">Year unknown</option>
                  @for (y of seasons; track y) {
                    <option [value]="y">{{ seasonName(y) }}</option>
                  }
                </select>
              </div>
              <div class="k-field">
                <label for="bulk-game">Game</label>
                <select
                  id="bulk-game"
                  class="k-select"
                  (change)="choose({ game: $any($event.target).value })"
                >
                  <option
                    value="keep"
                    [selected]="bulk().game === 'keep'"
                  >
                    Do not change
                  </option>
                  <option value="none">No game</option>
                  @for (g of bulkGames(); track g.id) {
                    <option [value]="g.id">Game {{ g.number }}</option>
                  }
                </select>
              </div>
              <div class="k-field">
                <span
                  class="k-label"
                  aria-hidden="true"
                >
                  Add players
                </span>
                <sfl-select
                  label="Add players"
                  placeholder="Find a player"
                  [options]="playerOptions()"
                  [multiple]="true"
                  [values]="bulk().players"
                  (valuesChange)="choose({ players: [...$event] })"
                />
              </div>
              <div class="k-field">
                <sfl-tag-input
                  label="Add tags"
                  [known]="tags()"
                  [labels]="bulkTags()"
                  (labelsChange)="choose({ tags: $event.join(', ') })"
                />
              </div>
            </div>
            @if (squad().length) {
              <div class="k-row">
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  (click)="choose({ players: squad() })"
                >
                  Everybody of the game ({{ squad().length }})
                </button>
              </div>
            }
            <div class="k-row">
              <button
                sflBtn
                type="button"
                [disabled]="busy()"
                (click)="apply('published')"
              >
                {{ ready() ? 'Apply and publish' : 'Publish' }}
              </button>
              <button
                sflBtn
                variant="ghost"
                type="button"
                [disabled]="busy()"
                (click)="apply('hidden')"
              >
                {{ ready() ? 'Apply, keep hidden' : 'Hide' }}
              </button>
              <button
                sflBtn
                variant="danger"
                type="button"
                [disabled]="busy()"
                (click)="askDelete()"
              >
                Delete
              </button>
              <button
                sflBtn
                variant="ghost"
                type="button"
                [disabled]="busy()"
                (click)="clear()"
              >
                Cancel
              </button>
            </div>
          </section>
        }
        @if (failed()) {
          <sfl-state
            kind="error"
            title="The files did not load"
          >
            <button
              sflBtn
              type="button"
              (click)="load(true)"
            >
              Try again
            </button>
          </sfl-state>
        } @else if (loading() && !items().length) {
          <sfl-state kind="loading" />
        } @else if (!items().length) {
          <sfl-state
            [title]="
              sought()
                ? 'Nothing found'
                : queue() === 'All'
                  ? 'No photos yet'
                  : 'Nothing waits here'
            "
            [text]="
              sought()
                ? 'No file has this season and game.'
                : 'Add the first files with the form above.'
            "
          />
        } @else {
          <label class="k-row">
            <input
              type="checkbox"
              [checked]="allChosen()"
              (change)="toggleAll($any($event.target).checked)"
            />
            Choose all shown
          </label>
          <ul class="k-list">
            @for (m of items(); track m.id; let i = $index) {
              <li class="item">
                <input
                  type="checkbox"
                  [attr.aria-label]="'Choose ' + name(m, i)"
                  [checked]="chosen().has(m.id)"
                  (change)="toggle(m.id)"
                />
                <img
                  class="thumb"
                  loading="lazy"
                  [src]="url(m, 320)"
                  [alt]="name(m, i)"
                />
                <span class="k-grow">
                  <input
                    class="k-input"
                    type="text"
                    maxlength="200"
                    placeholder="Caption"
                    [attr.aria-label]="'Caption, ' + name(m, i)"
                    [disabled]="saving() === m.id"
                    [value]="m.caption"
                    (change)="rename(m, $any($event.target).value.trim())"
                  />
                  <span class="k-muted k-small">
                    <sfl-people-text
                      [text]="about(m)"
                      [people]="named()"
                    />
                  </span>
                </span>
                @if (m.gameId && m.status !== 'hidden') {
                  <label class="k-check">
                    <input
                      type="checkbox"
                      [attr.aria-label]="'Preview of the game, ' + name(m, i)"
                      [checked]="!!m.cover"
                      [disabled]="saving() === m.id"
                      (change)="preview(m, $any($event.target).checked)"
                    />
                    Preview
                  </label>
                }
                @if (m.source === 'upload') {
                  <button
                    sflBtn
                    variant="ghost"
                    size="sm"
                    type="button"
                    [attr.aria-label]="'Download the original, ' + name(m, i)"
                    [disabled]="saving() === m.id"
                    (click)="original(m)"
                  >
                    Original
                  </button>
                }
                @if (m.status === 'hidden') {
                  <sfl-badge tone="muted">Hidden</sfl-badge>
                }
              </li>
            }
          </ul>
          @if (hasMore()) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="loading()"
              (click)="load(false)"
            >
              Show more
            </button>
          }
        }
      </sfl-card>
    </div>
  `,
})
export class AdminMediaPageComponent {
  private readonly media = inject(MediaService);
  private readonly tagsApi = inject(TagsService);
  private readonly gamesStore = inject(GamesStore);
  private readonly playersStore = inject(PlayersStore);
  private readonly dialog = inject(MatDialog);
  private readonly notify = injectNotifier();

  protected readonly url = mediaUrl;
  protected readonly space = space;
  protected readonly warnFrom = MEDIA_WARN_BYTES;
  protected readonly queues = QUEUES;
  protected readonly seasons = Array.from(
    { length: seasonOf(new Date()) - FIRST_SEASON + 1 },
    (_, i) => seasonOf(new Date()) - i,
  );

  // ---- what goes with new files
  protected readonly season = signal<number | null>(null);
  protected readonly gameId = signal('');
  protected readonly hidden = signal(false);
  protected readonly fields = computed<MediaInput>(() => ({
    season: this.season() ?? undefined,
    gameId: this.gameId() || undefined,
    status: this.hidden() ? 'hidden' : undefined,
  }));
  private readonly gamesOf = (season: number | null) =>
    this.gamesStore
      .gamesEntities()
      .filter(g => g.season === season && g.status !== 'furture');
  protected readonly games = computed(() => this.gamesOf(this.season()));

  protected readonly tag = computed(() =>
    gameTag(
      this.season(),
      this.games().find(g => g.id === this.gameId())?.number,
    ),
  );

  // ---- the album of the chosen game (S15.24)
  protected readonly album = signal<readonly MediaDTO[]>([]);
  /** The list below changed something: the album is read again. */
  private readonly touched = signal(0);
  protected readonly squadToMark = computed<MarkedPlayer[]>(() => {
    const game = this.games().find(g => g.id === this.gameId());
    const players = new Map(
      this.playersStore.playersEntities().map(p => [p.id, p]),
    );
    return [...new Set((game?.statistics ?? []).map(s => s.playerId))].map(
      id => {
        const player = players.get(id);
        return {
          id,
          label: this.nameOf(id),
          nickname: player ? adminNickname(player) : '',
        };
      },
    );
  });

  /** Active on the day of the last game of the season: photos of old seasons show those who played then. */
  protected readonly everybody = computed(() => {
    const games = gamesToActivity(this.gamesStore.gamesEntities());
    const lastDay = Math.max(...games.map(g => g.playedAt.getTime()));
    return playerOptions(offeredPlayers(this.playersStore.playersEntities()), {
      activity: leagueActivity(
        games,
        new Date(Math.min(Date.now(), games.length ? lastDay : Infinity)),
      ),
      recent: 'active',
    });
  });

  // ---- the list
  protected readonly queue = signal<Queue>('All');
  /** What is typed, and what is looked for since the last «Find» (S15.26). */
  protected readonly wanted = signal('');
  protected readonly sought = signal<ReturnType<typeof readGameTag>>(null);
  protected readonly notTag = signal(false);
  protected readonly soughtName = computed(() => {
    const { season, number } = this.sought() ?? {};
    return season
      ? `#${gameTag(season, number)}`
      : `game ${number} of every season`;
  });
  protected readonly items = signal<readonly MediaDTO[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly hasMore = signal(false);
  protected readonly saving = signal<string | null>(null);
  protected readonly summary = signal<MediaSummary | null>(null);
  protected readonly tags = signal<readonly TagDTO[]>([]);
  private request = 0;

  // ---- many at once
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly bulk = signal<BulkChoice>(EMPTY_BULK);
  protected readonly busy = signal(false);
  protected readonly ready = computed(() => hasChoice(this.bulk()));
  protected readonly bulkTags = computed(
    () => parseTagList(this.bulk().tags).labels,
  );
  protected readonly bulkGames = computed(() =>
    this.gamesOf(Number(this.bulk().season) || null),
  );
  /** Who played the chosen game. */
  protected readonly squad = computed<string[]>(() => {
    const game = this.bulkGames().find(g => g.id === this.bulk().game);
    return (game?.statistics ?? []).map(s => s.playerId);
  });
  protected readonly allChosen = computed(
    () =>
      this.items().length > 0 &&
      this.items().every(m => this.chosen().has(m.id)),
  );
  private readonly names = computed(
    () =>
      new Map(
        this.playersStore.playersEntities().map(p => [p.id, adminNameOf(p)]),
      ),
  );
  protected readonly playerOptions = computed<SelectOption[]>(() =>
    offeredPlayers(
      this.playersStore.playersEntities(),
      new Set(this.bulk().players),
    ).map(p => ({
      id: p.id,
      label: adminNameOf(p),
      person: p.id,
      also: adminNickname(p),
    })),
  );

  constructor() {
    this.load(true);
    this.loadTags();
    effect(() => {
      const season = Number(this.bulk().season) || this.season();
      if (season) {
        untracked(() => this.gamesStore.initGamesStore({ season }));
      }
    });
    effect(onCleanup => {
      const gameId = this.gameId();
      this.touched();
      if (!gameId) return untracked(() => this.album.set([]));
      const sub = this.media
        .find({ gameId, all: true, sort: 'old', limit: 200 })
        .pipe(toResult())
        .subscribe(result => {
          if (result.ok) this.album.set(result.value);
          else this.notify.fail(apiErrorMessage(result.error));
        });
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected seasonName(year: number) {
    return seasonLabel(year);
  }

  protected readonly named = computed(() =>
    [...this.names()].map(([id, name]) => ({ id, name })),
  );

  protected readonly nameOf = (id: string) => this.names().get(id) ?? 'Player';

  protected name(m: MediaDTO, i: number) {
    return m.caption || `${m.kind} ${i + 1}`;
  }

  protected about(m: MediaDTO) {
    const byId = new Map(this.tags().map(t => [t.id, t.label]));
    return [
      m.kind === 'video'
        ? m.source === 'youtube'
          ? 'YouTube'
          : `Video ${durationText(m)}`
        : '',
      m.season ? `#${mediaTag(m)}` : 'Year unknown',
      m.gameId ? '' : 'No game',
      ...m.playerIds.map(id => this.nameOf(id)),
      ...m.tagIds.map(id => `#${byId.get(id) ?? '…'}`),
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected pickSeason(value: string) {
    this.season.set(Number(value) || null);
    this.pickGame('');
  }

  protected pickGame(id: string) {
    this.gameId.set(id);
    this.album.set([]);
  }

  protected pickQueue(name: string) {
    this.queue.set(QUEUES.find(q => q === name) ?? 'All');
    this.clear();
    this.load(true);
  }

  protected findByTag() {
    const sought = readGameTag(this.wanted());
    this.notTag.set(!sought && !!this.wanted().trim());
    if (this.notTag()) return;
    this.sought.set(sought);
    this.clear();
    this.load(true);
  }

  protected load(reset: boolean) {
    const request = ++this.request;
    const queue = this.queue();
    const filter: MediaFilter = {
      all: true,
      ...(queue === 'Untagged' ? { untagged: true } : {}),
      ...(queue === 'Hidden' ? { status: 'hidden' } : {}),
      season: this.sought()?.season,
      gameNumber: this.sought()?.number,
      limit: PAGE + 1,
      offset: reset ? 0 : this.items().length,
    };
    this.loading.set(true);
    this.failed.set(false);
    this.media
      .find(filter)
      .pipe(toResult())
      .subscribe(result => {
        if (request !== this.request) return;
        this.loading.set(false);
        if (!result.ok) return this.failed.set(true);
        const page = result.value.slice(0, PAGE);
        this.items.update(list => (reset ? page : [...list, ...page]));
        this.hasMore.set(result.value.length > PAGE);
      });
    if (reset) this.loadSummary();
  }

  private loadSummary() {
    this.media
      .summary()
      .pipe(toResult())
      .subscribe(r => {
        if (r.ok) this.summary.set(r.value);
      });
  }

  private loadTags() {
    this.tagsApi
      .list()
      .pipe(toResult())
      .subscribe(r => {
        if (r.ok) this.tags.set(r.value);
      });
  }

  protected onAdded(m: MediaDTO) {
    this.items.update(list => [m, ...list.filter(x => x.id !== m.id)]);
    if (this.gameId() && m.gameId === this.gameId()) {
      this.album.update(list =>
        byPlace([...list.filter(x => x.id !== m.id), m]),
      );
    }
    this.loadSummary();
  }

  /** The list below shows the same photos. */
  protected reordered(album: readonly MediaDTO[]) {
    const left = this.album()
      .filter(m => !album.some(x => x.id === m.id))
      .map(m => ({ ...m, gameId: null, cover: false }));
    this.album.set(album);
    this.replace([...album, ...left]);
  }

  protected rename(m: MediaDTO, caption: string) {
    if (caption === m.caption) return;
    this.saving.set(m.id);
    this.media
      .update(m.id, { caption })
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(null);
        if (!result.ok) return this.notify.fail(apiErrorMessage(result.error));
        this.replace([result.value]);
        this.touched.update(n => n + 1);
        this.notify.success('Caption saved');
      });
  }

  /** What Home and Games show for the game (S15.21): one in a game, the first photo without it. */
  protected preview(m: MediaDTO, cover: boolean) {
    const before = this.items();
    // At once, so a refusal puts the box back to what is stored
    this.items.set(
      before.map(x =>
        x.id === m.id
          ? { ...x, cover }
          : cover && x.gameId === m.gameId
            ? { ...x, cover: false }
            : x,
      ),
    );
    this.saving.set(m.id);
    this.media
      .update(m.id, { cover })
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(null);
        if (!result.ok) {
          this.items.set(before);
          return this.notify.fail(apiErrorMessage(result.error));
        }
        this.touched.update(n => n + 1);
        this.notify.success(
          cover
            ? 'It is the preview of the game now'
            : 'The preview is the first photo of the game again',
        );
      });
  }

  /** By a request with the token: the address of the original opens nothing by itself. */
  protected original(m: MediaDTO) {
    this.saving.set(m.id);
    this.media
      .original(m.id)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(null);
        if (!result.ok) return this.notify.fail(apiErrorMessage(result.error));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(result.value);
        const type = result.value.type.split('/')[1];
        link.download = `sfl-${m.id}.${type === 'jpeg' ? 'jpg' : type}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      });
  }

  private replace(changed: readonly MediaDTO[]) {
    const byId = new Map(changed.map(m => [m.id, m]));
    this.items.update(list => list.map(m => byId.get(m.id) ?? m));
  }

  // ---- many at once
  protected toggle(id: string) {
    this.chosen.update(old => {
      const next = new Set(old);
      if (!next.delete(id) && next.size < MEDIA_BULK_MAX) next.add(id);
      return next;
    });
  }

  protected toggleAll(all: boolean) {
    this.chosen.set(
      new Set(
        all
          ? this.items()
              .slice(0, MEDIA_BULK_MAX)
              .map(m => m.id)
          : [],
      ),
    );
  }

  protected clear() {
    this.chosen.set(new Set());
    this.bulk.set(EMPTY_BULK);
  }

  protected choose(change: Partial<BulkChoice>) {
    this.bulk.update(old => ({ ...old, ...change }));
  }

  protected apply(status: MediaDTO['status']) {
    const input = bulkInput([...this.chosen()], this.bulk(), status);
    this.busy.set(true);
    this.media
      .bulk(input)
      .pipe(toResult())
      .subscribe(result => {
        this.after(result, `${input.ids.length} files saved`);
        if (result.ok && input.addTags) this.loadTags();
      });
  }

  protected askDelete() {
    const ids = [...this.chosen()];
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Delete ${ids.length} files?`,
          text: 'The files and their copies are erased from the site. This cannot be undone. To take them off the public pages only, use Hide.',
          confirmLabel: 'Delete',
        },
      })
      .afterClosed()
      .pipe(
        switchMap((yes: boolean) => {
          if (!yes) return of(null);
          this.busy.set(true);
          return from(ids).pipe(
            concatMap(id => this.media.delete(id)),
            last(),
            toResult(),
          );
        }),
      )
      .subscribe(result => {
        if (result) this.after(result, `${ids.length} files deleted`);
      });
  }

  private after(result: ApiResult<unknown>, message: string) {
    this.busy.set(false);
    if (result.ok) {
      this.notify.success(message);
      this.clear();
    } else {
      this.notify.fail(apiErrorMessage(result.error));
    }
    // Some of the files may be done even after a failure
    this.load(true);
    this.touched.update(n => n + 1);
  }
}
