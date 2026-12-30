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
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { type MediaNames, PhotoGridComponent } from '@entities/media';
import { playerLinks, PlayersService, PlayersStore } from '@entities/player';
import { TagsService } from '@entities/tag';
import { seasonLabel } from '@sfl/domain';
import type { MediaDTO, TagDTO, TagPageDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { gameName } from '@shared/lib/game-name';
import { KIT } from '@shared/ui/kit';
import { catchError, of } from 'rxjs';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

/** The rows of a group before "Show all". */
const FIRST = 12;

/** Everything with one tag (S14.5, board TagPage): the games, the players, the photos. */
@Component({
  selector: 'sfl-tag-page',
  providers: [PlayersService, PlayersStore],
  imports: [DateTextPipe, PhotoGridComponent, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    h1 {
      overflow-wrap: anywhere;
    }
    .score {
      font-family: var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-accent);
    }
    .players {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 20px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
  template: `
    <div class="k-page">
      <nav
        class="k-small k-muted"
        aria-label="Breadcrumb"
      >
        <a [routerLink]="'/tags' | sflPage">Tags</a>
        / {{ page()?.tag?.label ?? slug() }}
      </nav>

      @switch (state()) {
        @case ('loading') {
          <sfl-state kind="loading" />
        }
        @case ('missing') {
          <sfl-state
            title="There is no such tag"
            text="It may have been renamed, or nothing with it is published yet."
          >
            <a
              *sflPage="'/tags'"
              class="k-link"
              routerLink="/tags"
            >
              All tags
            </a>
          </sfl-state>
        }
        @case ('error') {
          <sfl-state
            kind="error"
            title="The tag did not load"
          >
            <button
              sflBtn
              type="button"
              (click)="load(slug())"
            >
              Try again
            </button>
          </sfl-state>
        }
      }

      @if (page(); as p) {
        <sfl-page-head
          [title]="'#' + p.tag.label"
          [lead]="p.tag.description || 'Everything with this tag.'"
        />

        @if (p.games.length) {
          <sfl-section [title]="'Games · ' + p.games.length">
            <ul
              class="k-list"
              data-tag-games
            >
              @for (g of games(); track g.id) {
                <li>
                  <span class="k-grow">
                    <a
                      [routerLink]="
                        ['/games/details', g.season, g.number] | sflPage
                      "
                    >
                      {{ season(g.season) }} · {{ gameName(g.number) }}
                    </a>
                    <span class="k-muted k-small">
                      {{ g.playedAt | sflDate: 'day' : 'UTC' }}
                    </span>
                  </span>
                  <span>
                    {{ g.teams[0]?.name }}
                    <b class="score">
                      {{ g.teams[0]?.goals ?? '–' }} :
                      {{ g.teams[1]?.goals ?? '–' }}
                    </b>
                    {{ g.teams[1]?.name }}
                  </span>
                </li>
              }
            </ul>
            @if (p.games.length > games().length) {
              <button
                sflBtn
                variant="ghost"
                type="button"
                (click)="allGames.set(true)"
              >
                Show all {{ p.games.length }} games
              </button>
            }
          </sfl-section>
        }

        @if (p.players.length) {
          <sfl-section [title]="'Players · ' + p.players.length">
            <ul class="players">
              @for (x of p.players; track x.id) {
                <li>
                  <a [routerLink]="['/players', x.id] | sflPage">
                    <sfl-person-name
                      [of]="x.id"
                      [text]="x.displayName"
                    />
                  </a>
                </li>
              }
            </ul>
          </sfl-section>
        }

        @if (p.media.length) {
          <sfl-section [title]="'Photos · ' + p.media.length">
            <sfl-photo-grid
              [photos]="photos()"
              [people]="people()"
              [tags]="tagNames()"
            />
            @if (p.media.length > photos().length) {
              <button
                sflBtn
                variant="ghost"
                type="button"
                (click)="allPhotos.set(true)"
              >
                Show all {{ p.media.length }} photos
              </button>
            }
          </sfl-section>
        }
      }
    </div>
  `,
})
export class TagPageComponent {
  private readonly api = inject(TagsService);
  private readonly router = inject(Router);
  readonly slug = input('');

  private readonly players = inject(PlayersStore);
  /** Who is on the photos and what else they are tagged with (S15.29). */
  protected readonly people = computed<MediaNames>(() =>
    playerLinks(this.players.playersEntities()),
  );
  private readonly all = toSignal(
    this.api.list().pipe(catchError(() => of<TagDTO[]>([]))),
    { initialValue: [] },
  );
  protected readonly tagNames = computed<MediaNames>(
    () =>
      new Map(
        this.all().map(t => [
          t.id,
          { label: t.label, link: ['/tags', t.slug] },
        ]),
      ),
  );

  protected readonly season = seasonLabel;
  protected readonly gameName = gameName;
  protected readonly state = signal<'loading' | 'ready' | 'missing' | 'error'>(
    'loading',
  );
  protected readonly page = signal<TagPageDTO | null>(null);
  protected readonly allGames = signal(false);
  protected readonly allPhotos = signal(false);
  protected readonly games = computed(() => {
    const games = this.page()?.games ?? [];
    return this.allGames() ? games : games.slice(0, FIRST);
  });
  protected readonly photos = computed(() => {
    const media = (this.page()?.media ?? []) as MediaDTO[];
    return this.allPhotos() ? media : media.slice(0, FIRST);
  });

  constructor() {
    effect(onCleanup => {
      const slug = this.slug();
      // The page of an alias has moved to the address of its tag: it is loaded already
      const loaded = untracked(() => this.page()?.tag.slug === slug);
      if (!slug || loaded) return;
      const sub = untracked(() => this.load(slug));
      onCleanup(() => sub.unsubscribe());
    });
  }

  protected load(slug: string) {
    this.state.set('loading');
    this.page.set(null);
    this.allGames.set(false);
    this.allPhotos.set(false);
    return this.api
      .page(slug)
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) {
          return this.state.set(
            result.error.status === 404 ? 'missing' : 'error',
          );
        }
        this.page.set(result.value);
        this.state.set('ready');
        // An alias or an old name leads to the address of the tag itself
        const { slug: own } = result.value.tag;
        if (own !== slug) {
          void this.router.navigate(['/tags', own], { replaceUrl: true });
        }
      });
  }
}
