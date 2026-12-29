import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  type MediaFilter,
  type MediaNames,
  MediaService,
  PhotoGridComponent,
} from '@entities/media';
import { PlayersService, PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import { gameTag, gameTagSpellings, seasonLabel } from '@sfl/domain';
import type { MediaDTO, MediaFolders, TagDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { FeatureService, KIT, type SelectOption } from '@shared/ui/kit';
import {
  type AlbumFilter,
  alsoOn,
  readFilter,
  toQuery,
  writeFilter,
} from '../model/album-filter';

const PAGE = 24;
const QUICK = 8;
const KINDS = ['Everything', 'Photos', 'Videos'] as const;
const MATCHES = ['All of them', 'Any of them'] as const;
const SORTS = ['Newest first', 'Oldest first'] as const;

interface Chip {
  /** The id of a player: the label is his name. */
  person?: string;
  id: string;
  label: string;
  off: () => void;
}

/**
 * The album of the league (S15.9): seasons and games are folders made by the marks of the photos,
 * one line finds players, games, seasons and tags. Every choice is in the address.
 */
@Component({
  selector: 'sfl-media-page',
  imports: [PhotoGridComponent, ...KIT],
  providers: [MediaService, PlayersService, PlayersStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .folders {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .find {
      max-width: 560px;
    }
    h2 {
      margin: 0;
    }
  `,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_PUBLIC_MEDIA_PAGE'"
    >
      <sfl-page-head
        title="Photo and video"
        lead="Open a season or a game, or find a player, a game or a tag."
      />
      <sfl-card flag="FF_PUBLIC_MEDIA_PAGE">
        <nav aria-label="Folders of the album">
          <ul class="folders">
            <li>
              <button
                sflBtn
                size="sm"
                type="button"
                [variant]="f().season === null ? 'primary' : 'ghost'"
                [attr.aria-pressed]="f().season === null"
                (click)="set({ season: null, game: null })"
              >
                All seasons
              </button>
            </li>
            @for (folder of folders(); track folder.season) {
              @let value = folder.season ?? 'unknown';
              <li>
                <button
                  sflBtn
                  size="sm"
                  type="button"
                  [variant]="f().season === value ? 'primary' : 'ghost'"
                  [attr.aria-pressed]="f().season === value"
                  (click)="set({ season: value, game: null })"
                >
                  {{ seasonName(value) }} · {{ folder.total }}
                </button>
              </li>
            }
          </ul>
          @if (folder(); as x) {
            <ul
              class="folders"
              style="margin-top: 8px"
              data-games
            >
              @if (x.noGame) {
                <li>
                  <button
                    sflBtn
                    size="sm"
                    type="button"
                    [variant]="f().game === 'none' ? 'primary' : 'ghost'"
                    [attr.aria-pressed]="f().game === 'none'"
                    (click)="toggleGame('none')"
                  >
                    No game · {{ x.noGame }}
                  </button>
                </li>
              }
              @for (g of x.games; track g.gameId) {
                <li>
                  <button
                    sflBtn
                    size="sm"
                    type="button"
                    [variant]="f().game === g.gameId ? 'primary' : 'ghost'"
                    [attr.aria-pressed]="f().game === g.gameId"
                    (click)="toggleGame(g.gameId)"
                  >
                    Game {{ g.number }} · {{ g.total }}
                  </button>
                </li>
              }
            </ul>
          }
        </nav>

        <div class="find">
          <sfl-select
            (keydown.backspace)="backspace($event)"
            label="Find by a player, a game, a season or a tag"
            placeholder="Player, game, season or tag"
            [options]="options()"
            [value]="null"
            (valueChange)="pick($event)"
          />
        </div>
        @if (chips().length) {
          <div
            class="k-row"
            role="group"
            aria-label="What is looked for"
          >
            @for (c of chips(); track c.id) {
              <button
                sflBtn
                size="sm"
                type="button"
                [attr.aria-label]="'Remove ' + c.label"
                (click)="c.off()"
              >
                <sfl-person-name
                  [of]="c.person"
                  [text]="c.label"
                />
                &ngsp;×
              </button>
            }
            @if (marks() > 1) {
              <sfl-segmented
                label="Photos with"
                [options]="matches"
                [value]="f().match === 'any' ? matches[1] : matches[0]"
                (changed)="
                  set({ match: $event === matches[1] ? 'any' : 'all' })
                "
              />
            }
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              (click)="copyLink()"
            >
              {{ copied() ? 'Copied' : 'Copy link to this search' }}
            </button>
          </div>
        }
        @if (quick().length) {
          <div
            class="k-row"
            role="group"
            [attr.aria-label]="quickTitle()"
          >
            <span class="k-small k-muted">{{ quickTitle() }}</span>
            @for (q of quick(); track q.id) {
              <button
                sflBtn
                variant="ghost"
                size="sm"
                type="button"
                (click)="pick(q.id)"
              >
                <sfl-person-name
                  [of]="q.person"
                  [text]="q.label"
                />
              </button>
            }
          </div>
        }
        <div class="k-row">
          <sfl-segmented
            label="Kind"
            [options]="kinds"
            [value]="kindName()"
            (changed)="pickKind($event)"
          />
          <sfl-segmented
            label="Order"
            [options]="sorts"
            [value]="f().sort === 'old' ? sorts[1] : sorts[0]"
            (changed)="set({ sort: $event === sorts[1] ? 'old' : 'new' })"
          />
        </div>

        @if (state() === 'error') {
          <sfl-state
            kind="error"
            title="The album did not load"
          >
            <button
              sflBtn
              type="button"
              (click)="load(true)"
            >
              Try again
            </button>
          </sfl-state>
        } @else if (state() === 'loading' && !photos().length) {
          <sfl-state kind="loading" />
        } @else if (!photos().length) {
          <sfl-state
            title="Nothing found"
            text="No photo or video fits this choice."
          />
        } @else {
          @if (linked(); as photo) {
            <h2 class="k-label">From the link</h2>
            <sfl-photo-grid
              [photos]="[photo]"
              [people]="people()"
              [tags]="tagNames()"
              [open]="photo.id"
            />
          }
          @for (group of groups(); track group.id) {
            @if (group.title) {
              <h2 class="k-label">{{ group.title }}</h2>
            }
            <sfl-photo-grid
              [photos]="group.photos"
              [people]="people()"
              [tags]="tagNames()"
              [open]="open() ?? null"
            />
          }
        }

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
      </sfl-card>
    </div>
  `,
})
export class MediaPageComponent {
  private readonly media = inject(MediaService);
  private readonly tagsApi = inject(TagsService);
  private readonly playersStore = inject(PlayersStore);
  private readonly router = inject(Router);
  private readonly features = inject(FeatureService);

  // ---- the parameters of the address
  readonly season = input<string>();
  readonly game = input<string>();
  readonly kind = input<string>();
  readonly players = input<string>();
  readonly tags = input<string>();
  readonly match = input<string>();
  readonly sort = input<string>();
  /** A photo to open at once. */
  readonly open = input<string>();

  protected readonly kinds = KINDS;
  protected readonly matches = MATCHES;
  protected readonly sorts = SORTS;

  protected readonly f = computed(
    () =>
      readFilter({
        season: this.season(),
        game: this.game(),
        kind: this.kind(),
        players: this.players(),
        tags: this.tags(),
        match: this.match(),
        sort: this.sort(),
      }),
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  protected readonly kindName = computed(() => {
    const { kind } = this.f();
    return kind === 'photo' ? KINDS[1] : kind === 'video' ? KINDS[2] : KINDS[0];
  });
  protected readonly marks = computed(
    () => this.f().players.length + this.f().tags.length,
  );

  // ---- what is there to choose from
  protected readonly folders = signal<MediaFolders>([]);
  private readonly allTags = signal<readonly TagDTO[] | null>(null);
  protected readonly folder = computed(() => {
    const { season } = this.f();
    return season === null
      ? null
      : (this.folders().find(x => (x.season ?? 'unknown') === season) ?? null);
  });
  private readonly names = computed(
    () =>
      new Map(
        this.playersStore.playersEntities().map(p => [p.id, p.displayName]),
      ),
  );
  private readonly mediaTags = computed(() =>
    (this.allTags() ?? [])
      .filter(t => t.counts.media > 0)
      .sort((a, b) => b.counts.media - a.counts.media),
  );
  protected readonly people = computed<MediaNames>(
    () =>
      new Map(
        [...this.names()].map(([id, label]) => [
          id,
          {
            label,
            link: ['/players', id],
          },
        ]),
      ),
  );
  protected readonly tagNames = computed<MediaNames>(() =>
    this.features.isOn('FF_PUBLIC_PAGE_TAGS')
      ? new Map(
          (this.allTags() ?? []).map(t => [
            t.id,
            { label: t.label, link: ['/tags', t.slug] },
          ]),
        )
      : new Map(),
  );
  protected readonly options = computed<SelectOption[]>(() => {
    const { players, tags } = this.f();
    return [
      ...[...this.names()]
        .filter(([id]) => !players.includes(id))
        .map(([id, label]) => ({
          id: `player:${id}`,
          label,
          person: id,
          group: 'Players',
        })),
      ...this.folders().flatMap(x =>
        x.games.map(g => ({
          id: `game:${x.season}:${g.gameId}`,
          label: `Game ${g.number}, ${this.seasonName(x.season ?? 'unknown')}`,
          also: x.season
            ? gameTagSpellings(x.season, g.number).join(', ')
            : undefined,
          meta: String(g.total),
          group: 'Games',
        })),
      ),
      ...this.folders().map(x => ({
        id: `season:${x.season ?? 'unknown'}`,
        label: this.seasonName(x.season ?? 'unknown'),
        also: x.season ? gameTagSpellings(x.season).join(', ') : undefined,
        meta: String(x.total),
        group: 'Seasons',
      })),
      ...this.mediaTags()
        .filter(t => !tags.includes(t.slug))
        .map(t => ({
          id: `tag:${t.slug}`,
          label: `#${t.label}`,
          meta: String(t.counts.media),
          group: 'Tags',
        })),
    ];
  });
  protected readonly chips = computed<Chip[]>(() => {
    const { players, tags } = this.f();
    const label = (slug: string) =>
      this.allTags()?.find(t => t.slug === slug)?.label ?? slug;
    return [
      ...this.ownTag(),
      ...players.map(id => ({
        id: `player:${id}`,
        person: id,
        label: this.names().get(id) ?? 'Player',
        off: () => this.set({ players: players.filter(x => x !== id) }),
      })),
      ...tags.map(slug => ({
        id: `tag:${slug}`,
        label: `#${label(slug)}`,
        off: () => this.set({ tags: tags.filter(x => x !== slug) }),
      })),
    ];
  });
  /** The season and the game are one tag (S15.26): off goes the game first, then the season. */
  private readonly ownTag = computed<Chip[]>(() => {
    const { season, game } = this.f();
    if (typeof season !== 'number') return [];
    const number = this.folder()?.games.find(g => g.gameId === game)?.number;
    return [
      {
        id: 'own',
        label: `#${gameTag(season, number)}`,
        off: () => this.set(game ? { game: null } : { season: null }),
      },
    ];
  });
  protected readonly quickTitle = computed(() =>
    this.marks() ? 'Also often on them:' : 'Tags:',
  );
  protected readonly quick = computed<Omit<Chip, 'off'>[]>(() => {
    const { players, tags } = this.f();
    if (!this.marks()) {
      return this.mediaTags()
        .slice(0, QUICK)
        .map(t => ({
          id: `tag:${t.slug}`,
          label: `#${t.label} · ${t.counts.media}`,
        }));
    }
    const byId = new Map((this.allTags() ?? []).map(t => [t.id, t]));
    const chosen = tags.flatMap(slug => this.tagId(slug) ?? []);
    return [
      ...alsoOn(this.photos(), 'playerIds', players).flatMap(id => {
        const label = this.names().get(id);
        return label ? [{ id: `player:${id}`, label, person: id }] : [];
      }),
      ...alsoOn(this.photos(), 'tagIds', chosen).flatMap(id => {
        const tag = byId.get(id);
        return tag ? [{ id: `tag:${tag.slug}`, label: `#${tag.label}` }] : [];
      }),
    ];
  });

  // ---- the photos
  protected readonly photos = signal<readonly MediaDTO[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly hasMore = signal(false);
  protected readonly copied = signal(false);
  /** Inside a season the photos stand by games, as folders do; elsewhere it is one list. */
  protected readonly groups = computed(() => {
    const folder = this.folder();
    if (!folder || this.f().game) {
      return [{ id: 'all', title: '', photos: this.photos() }];
    }
    const numbers = new Map(folder.games.map(g => [g.gameId, g.number]));
    const groups = new Map<
      string,
      { id: string; title: string; photos: MediaDTO[] }
    >();
    for (const photo of this.photos()) {
      const id = photo.gameId ?? 'none';
      const group = groups.get(id) ?? {
        id,
        title: photo.gameId ? `Game ${numbers.get(id) ?? '?'}` : 'No game',
        photos: [],
      };
      group.photos.push(photo);
      groups.set(id, group);
    }
    return [...groups.values()];
  });
  private request = 0;

  constructor() {
    this.media
      .folders()
      .pipe(toResult())
      .subscribe(r => {
        if (r.ok) this.folders.set(r.value);
      });
    // Without the tags the album works, only not by tags
    this.tagsApi
      .list()
      .pipe(toResult())
      .subscribe(r => this.allTags.set(r.ok ? r.value : []));
    effect(() => {
      const waits = this.f().tags.length > 0 && this.allTags() === null;
      if (waits) return;
      this.f();
      untracked(() => this.load(true));
    });
  }

  protected seasonName(season: number | 'unknown') {
    return season === 'unknown' ? 'Year unknown' : seasonLabel(season);
  }

  protected set(change: Partial<AlbumFilter>) {
    this.copied.set(false);
    void this.router.navigate(['/media'], {
      queryParams: writeFilter({ ...this.f(), ...change }),
      queryParamsHandling: 'merge',
    });
  }

  protected toggleGame(game: string) {
    this.set({ game: this.f().game === game ? null : game });
  }

  protected pickKind(kind: string) {
    this.set({
      kind: kind === KINDS[1] ? 'photo' : kind === KINDS[2] ? 'video' : null,
    });
  }

  /** `player:<id>`, `tag:<slug>`, `season:<year>` or `game:<year>:<id>`. */
  protected pick(id: string | null) {
    if (!id) return;
    const [kind, value, game] = id.split(':');
    const { players, tags } = this.f();
    const season = value === 'unknown' ? 'unknown' : Number(value) || null;
    if (kind === 'player') this.set({ players: [...players, value] });
    if (kind === 'tag') this.set({ tags: [...tags, value] });
    if (kind === 'season') this.set({ season, game: null });
    if (kind === 'game') this.set({ season, game });
  }

  /** In an empty box Backspace takes the last chip away. */
  protected backspace(event: Event) {
    if ((event.target as HTMLInputElement).value) return;
    this.chips().at(-1)?.off();
  }

  protected async copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }

  private tagId(slug: string) {
    return this.allTags()?.find(t => t.slug === slug)?.id;
  }

  /** The photo of the link when it is not among the loaded ones: it may stand far down the album. */
  private readonly asked = signal<MediaDTO | null>(null);
  protected readonly linked = computed(() => {
    const photo = this.asked();
    return photo && !this.photos().some(p => p.id === photo.id) ? photo : null;
  });

  private findLinked() {
    const id = this.open();
    if (!id || this.asked() || this.photos().some(p => p.id === id)) return;
    this.media
      .find({ id })
      .pipe(toResult())
      .subscribe(result => {
        if (result.ok) this.asked.set(result.value[0] ?? null);
      });
  }

  protected load(reset: boolean) {
    const query: MediaFilter | null = toQuery(this.f(), s => this.tagId(s));
    const request = ++this.request;
    if (reset) this.photos.set([]);
    if (!query) {
      this.hasMore.set(false);
      return this.state.set('ready');
    }
    this.state.set('loading');
    this.media
      .find({ ...query, limit: PAGE + 1, offset: this.photos().length })
      .pipe(toResult())
      .subscribe(result => {
        // An answer to an older choice
        if (request !== this.request) return;
        if (!result.ok) return this.state.set('error');
        this.photos.update(list => [...list, ...result.value.slice(0, PAGE)]);
        this.hasMore.set(result.value.length > PAGE);
        this.state.set('ready');
        this.findLinked();
      });
  }
}
