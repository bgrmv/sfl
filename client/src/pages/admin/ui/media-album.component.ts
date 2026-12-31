import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { GamesStore, scoreSides } from '@entities/game';
import { durationText, MediaService, mediaUrl } from '@entities/media';
import { PlayersStore } from '@entities/player';
import { MEDIA_PAGE_MAX, type MediaAlbum, type MediaDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { dayText } from '@shared/lib/dates';
import { gameName } from '@shared/lib/game-name';
import { KIT } from '@shared/ui/kit';
import { peopleToMark } from '../model/media-people';
import { albumQuery } from '../model/media-view';
import type { AddTo } from './media-add.component';
import { GameMediaStripComponent } from './game-media-strip.component';

/**
 * The opened album (S15.32): the whole of it, whatever the filters are, with the order, the
 * preview, who is on it and the tags.
 */
@Component({
  selector: 'sfl-media-album-files',
  imports: [GameMediaStripComponent, ...KIT],
  providers: [GamesStore],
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
    @if (error()) {
      <sfl-state
        kind="error"
        title="The album did not load"
        [text]="error()"
      >
        <button
          sflBtn
          type="button"
          (click)="load(true)"
        >
          Try again
        </button>
      </sfl-state>
    } @else if (items()) {
      <sfl-game-media-strip
        [gameId]="album().gameId ?? ''"
        [archive]="true"
        [partial]="hasMore()"
        [start]="start()"
        [picked]="picked()"
        [squad]="people.squad()"
        [everybody]="people.everybody()"
        [nameOf]="nameOf()"
        [items]="items()!"
        (itemsChange)="items.set($event)"
        (pick)="pick.emit($event)"
        (stale)="load(true)"
      />
      @if (hasMore()) {
        <button
          sflBtn
          variant="ghost"
          type="button"
          [disabled]="loading()"
          (click)="load(false)"
        >
          Show more of the album
        </button>
      }
    } @else {
      <sfl-state
        kind="loading"
        [rows]="2"
      />
    }
  `,
})
export class MediaAlbumFilesComponent {
  private readonly media = inject(MediaService);
  private readonly gamesStore = inject(GamesStore);

  readonly album = input.required<MediaAlbum>();
  readonly start = input<string | null>(null);
  readonly picked = input.required<ReadonlySet<string>>();
  readonly nameOf = input.required<(id: string) => string>();
  readonly pick = output<string>();

  protected readonly people = peopleToMark(
    inject(PlayersStore),
    () => this.gamesStore.gamesEntities(),
    () => this.album().gameId,
  );
  protected readonly items = signal<readonly MediaDTO[] | null>(null);
  protected readonly hasMore = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');

  /** Read again when files came or went, not at every answer of the list. */
  private readonly content = computed(() => {
    const { key, ids } = this.album();
    return `${key} ${ids.length}`;
  });

  constructor() {
    effect(() => {
      this.content();
      untracked(() => {
        const { season, game } = this.album();
        this.load(true);
        if (season) {
          this.gamesStore.initGamesStore({ season, number: game?.number });
        }
      });
    });
  }

  protected load(reset: boolean) {
    const shown = reset ? [] : (this.items() ?? []);
    this.loading.set(true);
    this.error.set('');
    this.media
      .find({
        ...albumQuery(this.album()),
        limit: MEDIA_PAGE_MAX,
        offset: shown.length,
      })
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.items.set([...shown, ...result.value]);
        this.hasMore.set(result.value.length === MEDIA_PAGE_MAX);
      });
  }
}

/** One album in the list of the archive: what it is of, what waits in it, the first files. */
@Component({
  selector: 'sfl-media-album',
  imports: [MediaAlbumFilesComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    :host(.opened) {
      border-color: var(--sfl-accent);
    }
    .row {
      display: grid;
      grid-template-columns: 24px 250px minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px 16px;
      padding: 12px var(--sfl-pad-card);
    }
    .what {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) / 1.3 var(--sfl-font-head);
    }
    h3 span {
      color: var(--sfl-muted);
      font: 400 var(--sfl-fs-sm) / 1.3 var(--sfl-font-body);
    }
    /* The goals stand in one column: the eye finds the score without reading the names */
    dl {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      font-size: var(--sfl-fs-sm);
    }
    dl div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    dt {
      min-width: 0;
    }
    dd {
      margin: 0;
      font: 600 var(--sfl-fs-body) / 1.3 var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .counts {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    ul {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li button {
      position: relative;
      display: block;
      width: 100%;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: #fff;
      cursor: pointer;
    }
    li button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: var(--sfl-radius);
    }
    .hidden img {
      opacity: 0.4;
    }
    .mark {
      position: absolute;
      right: 4px;
      bottom: 4px;
      padding: 0 5px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 75%);
      font: 600 var(--sfl-fs-label) / 1.5 var(--sfl-font-body);
    }
    .files {
      padding: var(--sfl-pad-card);
      border-top: 1px solid var(--sfl-border);
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    @container (max-width: 1000px) {
      ul {
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }
      li:nth-child(n + 6) {
        display: none;
      }
    }
    @container (max-width: 760px) {
      .row {
        grid-template-columns: 24px minmax(0, 1fr) auto;
      }
      .row > span {
        display: none;
      }
      ul {
        grid-column: 1 / -1;
        grid-row: 2;
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
      li:nth-child(n + 5) {
        display: none;
      }
    }
  `,
  host: { '[class.opened]': 'open()' },
  template: `
    @let a = album();
    <div class="row">
      <input
        class="k-box"
        type="checkbox"
        [attr.aria-label]="'Choose all files, ' + name()"
        [checked]="chosenHere() === a.ids.length"
        [indeterminate]="chosenHere() > 0 && chosenHere() < a.ids.length"
        (change)="pickAll.emit($any($event.target).checked)"
      />
      <div class="what">
        <h3>
          {{ title() }}
          @if (sub()) {
            <span>{{ sub() }}</span>
          }
        </h3>
        @if (sides(); as s) {
          <dl>
            @for (t of s; track $index) {
              <div>
                <dt>
                  <sfl-team-name
                    [name]="t.name"
                    [person]="t.captain"
                  />
                </dt>
                <dd>{{ t.goals }}</dd>
              </div>
            }
          </dl>
        }
        <div class="counts">
          <span>{{ counts() }}</span>
          @if (a.game && a.game.status !== 'published') {
            <sfl-badge tone="muted">Not published</sfl-badge>
          }
          @if (a.hidden) {
            <span>{{ a.hidden }} hidden</span>
          }
          @if (a.untagged) {
            <span>{{ a.untagged }} without tags</span>
          }
        </div>
      </div>
      @if (open()) {
        <span></span>
      } @else {
        <ul [attr.aria-label]="'First files, ' + name()">
          @for (m of a.items; track m.id; let i = $index) {
            <li [class.hidden]="m.status === 'hidden'">
              <button
                type="button"
                [attr.aria-label]="'Open ' + fileName(m, i) + ', ' + name()"
                (click)="opened.emit(m.id)"
              >
                <img
                  loading="lazy"
                  alt=""
                  [src]="url(m, 320)"
                />
                @if (m.kind === 'video') {
                  <span class="mark">▶ {{ durationText(m) }}</span>
                }
              </button>
            </li>
          }
        </ul>
      }
      <button
        sflBtn
        variant="ghost"
        size="sm"
        type="button"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="(open() ? 'Close ' : 'Open ') + name()"
        (click)="open() ? closed.emit() : opened.emit(null)"
      >
        {{ open() ? 'Close' : 'Open' }}
      </button>
    </div>
    @if (open()) {
      <div class="files">
        @if (addTo(); as to) {
          <div class="k-row">
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              (click)="add.emit(to)"
            >
              Add files to this game
            </button>
          </div>
        }
        <sfl-media-album-files
          [album]="a"
          [start]="start()"
          [picked]="picked()"
          [nameOf]="nameOf()"
          (pick)="pick.emit($event)"
        />
      </div>
    }
  `,
})
export class MediaAlbumComponent {
  readonly album = input.required<MediaAlbum>();
  readonly open = input(false);
  /** The file the album was opened by. */
  readonly start = input<string | null>(null);
  readonly picked = input.required<ReadonlySet<string>>();
  readonly nameOf = input.required<(id: string) => string>();
  /** The id of the pressed file, or `null`. */
  readonly opened = output<string | null>();
  readonly closed = output();
  readonly pick = output<string>();
  readonly pickAll = output<boolean>();
  readonly add = output<AddTo>();

  protected readonly url = mediaUrl;
  protected readonly durationText = durationText;

  protected readonly title = computed(() => {
    const { game, gameId, day, season } = this.album();
    if (game) return gameName(game.number);
    if (gameId) return 'A game that is gone';
    return day ? dayText(day) : season ? 'Day unknown' : 'Year unknown';
  });
  protected readonly sub = computed(() => {
    const { gameId, day } = this.album();
    return gameId ? dayText(day) : 'No game';
  });
  /** Out of the list its season is not seen: a screen reader hears it with the name. */
  protected readonly name = computed(() => `${this.title()}, ${this.sub()}`);
  protected readonly sides = computed(() => {
    const { game } = this.album();
    if (!game?.statistics.length) return null;
    const { a, aId, b, bId } = scoreSides(game, this.nameOf());
    const { scoreFirstDraft = 0, scoreSecondDraft = 0 } = game.metadata;
    return [
      { name: a, captain: aId, goals: scoreFirstDraft },
      { name: b, captain: bId, goals: scoreSecondDraft },
    ];
  });
  protected readonly counts = computed(() => {
    const { photos, videos } = this.album();
    const many = (n: number, what: string) =>
      n ? [`${n} ${what}${n === 1 ? '' : 's'}`] : [];
    return [...many(photos, 'photo'), ...many(videos, 'video')].join(' · ');
  });
  protected readonly chosenHere = computed(
    () => this.album().ids.filter(id => this.picked().has(id)).length,
  );
  protected readonly addTo = computed<AddTo | null>(() => {
    const { game } = this.album();
    return (
      game && { season: game.season, gameId: game.id, number: game.number }
    );
  });

  protected fileName(m: MediaDTO, i: number) {
    return m.caption || `${m.kind} ${i + 1}`;
  }
}
