import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { GameService } from '@entities/game';
import { MediaService } from '@entities/media';
import {
  adminNameOf,
  adminNickname,
  offeredPlayers,
  PlayersService,
  PlayersStore,
} from '@entities/player';
import { TagsService } from '@entities/tag';
import {
  MEDIA_ALBUMS_MAX,
  MEDIA_BULK_MAX,
  MEDIA_WARN_BYTES,
  type MediaAlbum,
  type MediaSummary,
  type TagDTO,
} from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT, type SelectOption } from '@shared/ui/kit';
import { forkJoin } from 'rxjs';
import { space } from '../model/media-bulk';
import {
  EVERYTHING,
  type MediaView,
  readView,
  seasonOfAlbum,
  toQuery,
  writeView,
} from '../model/media-view';
import { type AddTo, MediaAddComponent } from './media-add.component';
import { MediaAlbumComponent } from './media-album.component';
import { MediaBulkComponent } from './media-bulk.component';
import { MediaFiltersComponent } from './media-filters.component';

const PAGE = 20;

/**
 * The archive of photos and videos (S15.32): a list of albums, each of a game, or of a day without
 * one, the newest first. The filters are in the address, the next albums come with the scroll. A
 * photo of a game that is not published, and a hidden one, are seen only here.
 */
@Component({
  selector: 'sfl-admin-media-page',
  imports: [
    MediaAddComponent,
    MediaAlbumComponent,
    MediaBulkComponent,
    MediaFiltersComponent,
    ...KIT,
  ],
  providers: [MediaService, GameService, PlayersService, PlayersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    p {
      margin: 0;
    }
    .list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    h2 {
      margin: 12px 0 0;
      font: 600 var(--sfl-fs-h2-compact) / 1.25 var(--sfl-font-head);
    }
    h2:first-child {
      margin-top: 0;
    }
    .end {
      display: grid;
      justify-items: center;
      min-height: 1px;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_MEDIA'"
    >
      <sfl-page-head
        title="Photo and video"
        lead="Albums by games, the newest first. Open one to put it in order and to mark who is on the photos."
      >
        <button
          sflBtn
          type="button"
          [attr.aria-expanded]="adding()"
          (click)="toggleAdd()"
        >
          {{ adding() ? 'Close' : 'Add files' }}
        </button>
      </sfl-page-head>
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
      @if (adding()) {
        <sfl-card
          #addCard
          flag="FF_ADMIN_PAGE_MEDIA"
          title="Add files"
        >
          <sfl-media-add
            [to]="addTo()"
            (added)="refresh()"
          />
        </sfl-card>
      }

      <sfl-card flag="FF_ADMIN_PAGE_MEDIA">
        <sfl-media-filters
          [view]="view()"
          [tags]="allTags()"
          [players]="playerOptions()"
          (changed)="set($event)"
        />
      </sfl-card>

      @if (state() === 'error') {
        <sfl-state
          kind="error"
          title="The albums did not load"
        >
          <button
            sflBtn
            type="button"
            (click)="load(true)"
          >
            Try again
          </button>
        </sfl-state>
      } @else if (state() === 'loading' && !albums().length) {
        <sfl-state kind="loading" />
      } @else if (!albums().length) {
        <sfl-state
          [title]="filtered() ? 'Nothing found' : 'No photos yet'"
          [text]="
            filtered()
              ? 'No photo or video fits these filters.'
              : 'Press «Add files» to add the first ones.'
          "
        />
      } @else {
        <p
          class="k-small k-muted"
          role="status"
        >
          {{ total() }} {{ total() === 1 ? 'album' : 'albums' }} · {{ files() }}
          {{ files() === 1 ? 'file' : 'files' }}
        </p>
        <div class="list">
          @for (a of albums(); track a.key; let i = $index) {
            @if (bySeason() && headOf(a) !== headOf(albums()[i - 1])) {
              <h2>{{ headOf(a) }}</h2>
            }
            <sfl-media-album
              [album]="a"
              [open]="opened()?.key === a.key"
              [start]="opened()?.file ?? null"
              [picked]="chosen()"
              [nameOf]="nameOf()"
              (opened)="open(a.key, $event)"
              (closed)="close()"
              (pick)="toggle([$event], !chosen().has($event))"
              (pickAll)="toggle(a.ids, $event)"
              (add)="addHere($event)"
            />
          }
        </div>
        <div
          #end
          class="end"
        >
          @if (hasMore()) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="state() === 'loading'"
              (click)="load(false)"
            >
              {{ state() === 'loading' ? 'Loading…' : 'Show more' }}
            </button>
          }
        </div>
      }
      @if (chosen().size) {
        <sfl-media-bulk
          [ids]="chosenIds()"
          [tags]="allTags()"
          [players]="playerOptions()"
          (cleared)="clear()"
          (done)="bulkDone($event.ok)"
        />
      }
    </div>
  `,
})
export class AdminMediaPageComponent {
  private readonly media = inject(MediaService);
  private readonly tagsApi = inject(TagsService);
  private readonly playersStore = inject(PlayersStore);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();

  // ---- the parameters of the address
  readonly season = input<string>();
  readonly game = input<string>();
  readonly of = input<string>();
  readonly kind = input<string>();
  readonly show = input<string>();
  readonly players = input<string>();
  readonly tags = input<string>();
  readonly match = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly sort = input<string>();

  protected readonly view = computed(
    () =>
      readView({
        season: this.season(),
        game: this.game(),
        of: this.of(),
        kind: this.kind(),
        show: this.show(),
        players: this.players(),
        tags: this.tags(),
        match: this.match(),
        from: this.from(),
        to: this.to(),
        sort: this.sort(),
      }),
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  protected readonly filtered = computed(
    () =>
      JSON.stringify({ ...this.view(), sort: 'new' }) !==
      JSON.stringify(EVERYTHING),
  );
  /** By the day of adding the seasons are mixed. */
  protected readonly bySeason = computed(() => this.view().sort !== 'added');

  protected readonly space = space;
  protected readonly warnFrom = MEDIA_WARN_BYTES;
  protected readonly headOf = (a: MediaAlbum | undefined) =>
    a ? seasonOfAlbum(a) : '';

  // ---- the list
  protected readonly albums = signal<readonly MediaAlbum[]>([]);
  protected readonly total = signal(0);
  protected readonly files = signal(0);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly hasMore = computed(
    () => this.albums().length < this.total(),
  );
  protected readonly opened = signal<{
    key: string;
    file: string | null;
  } | null>(null);
  protected readonly summary = signal<MediaSummary | null>(null);
  protected readonly allTags = signal<readonly TagDTO[]>([]);
  private request = 0;

  // ---- who is known
  private readonly names = computed(
    () =>
      new Map(
        this.playersStore.playersEntities().map(p => [p.id, adminNameOf(p)]),
      ),
  );
  protected readonly nameOf = computed(() => {
    const names = this.names();
    return (id: string) => names.get(id) ?? 'Player';
  });
  protected readonly playerOptions = computed<SelectOption[]>(() =>
    offeredPlayers(
      this.playersStore.playersEntities(),
      new Set(this.view().players),
    ).map(p => ({
      id: p.id,
      label: adminNameOf(p),
      person: p.id,
      also: adminNickname(p),
    })),
  );

  // ---- new files
  protected readonly adding = signal(false);
  protected readonly addTo = signal<AddTo | null>(null);
  private readonly addCard = viewChild('addCard', { read: ElementRef });

  protected toggleAdd() {
    this.addTo.set(null);
    this.adding.update(on => !on);
  }

  protected addHere(to: AddTo) {
    this.addTo.set(to);
    this.adding.set(true);
    afterNextRender(
      () =>
        (this.addCard()?.nativeElement as HTMLElement | undefined)
          ?.querySelector<HTMLElement>('select')
          ?.focus(),
      { injector: this.injector },
    );
  }

  // ---- many at once
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly chosenIds = computed(() => [...this.chosen()]);

  protected toggle(ids: readonly string[], on: boolean) {
    const next = new Set(this.chosen());
    for (const id of ids) {
      if (!on) next.delete(id);
      else if (next.size < MEDIA_BULK_MAX) next.add(id);
    }
    if (on && ids.some(id => !next.has(id))) {
      this.notify.fail(`Up to ${MEDIA_BULK_MAX} files at once`);
    }
    this.chosen.set(next);
  }

  protected clear() {
    this.chosen.set(new Set());
  }

  protected bulkDone(ok: boolean) {
    if (ok) this.clear();
    // The opened album reads itself anew
    this.opened.set(null);
    this.refresh();
    this.loadTags();
  }

  private readonly injector = inject(Injector);
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');

  constructor() {
    this.loadTags();
    effect(() => {
      this.view();
      untracked(() => {
        this.opened.set(null);
        this.clear();
        this.load(true);
      });
    });
    // Scrolling to the end asks the next albums (a browser without the observer has the button)
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) this.load(false);
        },
        { rootMargin: '600px' },
      );
      const watch = effect(
        () => {
          observer.disconnect();
          // Watched anew after each portion: a short one may leave the end in sight
          const el = this.end()?.nativeElement;
          if (this.state() === 'ready' && this.hasMore() && el) {
            observer.observe(el);
          }
        },
        { injector: this.injector },
      );
      destroy.onDestroy(() => {
        watch.destroy();
        observer.disconnect();
      });
    });
  }

  protected set(change: Partial<MediaView>) {
    void this.router.navigate([], {
      queryParams: writeView({ ...this.view(), ...change }),
      queryParamsHandling: 'merge',
    });
  }

  protected load(reset: boolean) {
    if (!reset && (this.state() === 'loading' || !this.hasMore())) return;
    if (reset) {
      this.albums.set([]);
      this.total.set(0);
      this.loadSummary();
    }
    this.ask([{ limit: PAGE, offset: this.albums().length }], false);
  }

  /** The same albums again, as many as are on the screen: nothing jumps under the reader. */
  protected refresh() {
    const pages = Math.max(
      1,
      Math.ceil(this.albums().length / MEDIA_ALBUMS_MAX),
    );
    this.ask(
      Array.from({ length: pages }, (_, i) => ({
        limit: MEDIA_ALBUMS_MAX,
        offset: i * MEDIA_ALBUMS_MAX,
      })),
      true,
    );
    this.loadSummary();
  }

  private ask(pages: { limit: number; offset: number }[], instead: boolean) {
    const request = ++this.request;
    this.state.set('loading');
    forkJoin(
      pages.map(page =>
        this.media.albums({ ...toQuery(this.view()), ...page }),
      ),
    )
      .pipe(toResult())
      .subscribe(result => {
        // An answer to an older choice
        if (request !== this.request) return;
        if (!result.ok) return this.state.set('error');
        const [{ total, files }] = result.value;
        const known = instead ? [] : this.albums();
        const keys = new Set(known.map(a => a.key));
        this.albums.set([
          ...known,
          // Somebody added a photo meanwhile: an album may come twice
          ...result.value
            .flatMap(r => r.albums)
            .filter(a => !keys.has(a.key) && keys.add(a.key)),
        ]);
        this.total.set(total);
        this.files.set(files);
        this.state.set('ready');
      });
  }

  protected open(key: string, file: string | null) {
    const left = this.opened();
    this.opened.set({ key, file });
    if (left && left.key !== key) this.refresh();
  }

  /** What was marked inside changes the row, and may take the album out of the filter. */
  protected close() {
    this.opened.set(null);
    this.refresh();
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
        if (r.ok) this.allTags.set(r.value);
      });
  }
}
