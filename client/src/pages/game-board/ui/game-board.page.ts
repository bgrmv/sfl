import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { format } from 'date-fns';
import { GameService, GamesStore, teamLabels } from '@entities/game';
import { goalMoments } from '@sfl/domain';
import { MVP_MEDAL_NAMES } from '@sfl/schemas';
import { GameCommentsComponent } from '@entities/comment';
import { MediaService, PhotoGridComponent } from '@entities/media';
import {
  PlayerChipComponent,
  PlayersService,
  PlayersStore,
  initials,
} from '@entities/player';
import { AuthService } from '@shared/auth/auth.service';
import { LINEUP } from '@shared/dummy';
import { KIT } from '@shared/ui/kit';

/**
 * Game page of the design. LIVE: the score, captains, MVP, scorers, squads and the story
 * (GamesStore + PlayersStore), the goals in order when the game has them. DUMMY: the line-up map
 * (`FF_GAME_MAP`); the photos and the comments are LIVE (MediaService, CommentsService).
 */
@Component({
  selector: 'sfl-game-board-page',
  imports: [
    GameCommentsComponent,
    PhotoGridComponent,
    PlayerChipComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .medal-1 {
      color: var(--sfl-gold);
    }
    .medal-2 {
      color: var(--sfl-silver);
    }
    .medal-3 {
      color: var(--sfl-bronze);
    }
  `,
  providers: [
    GameService,
    GamesStore,
    PlayersService,
    PlayersStore,
    MediaService,
  ],
  template: `
    <div class="k-page k-page--loose">
      <nav
        class="k-small k-muted"
        aria-label="Breadcrumb"
      >
        <a routerLink="/games">Games</a>
        / {{ season() }} / Game
        {{ number() }}
      </nav>

      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (!view()) {
        <sfl-state
          title="Game not found"
          text="This Saturday has no game yet."
        >
          <a
            sflBtn
            routerLink="/games"
          >
            All games
          </a>
        </sfl-state>
      } @else {
        @let v = view()!;
        <sfl-page-head
          [title]="'Game ' + number()"
          [lead]="v.date + ' · Season ' + season()"
        >
          <sfl-badge [tone]="v.published ? 'accent' : 'outline'">
            {{ v.published ? 'Published' : 'Draft' }}
          </sfl-badge>
          @if (canEdit()) {
            <a
              sflBtn
              variant="ghost"
              [routerLink]="['/admin/wizard', season(), number()]"
            >
              Edit
            </a>
          }
        </sfl-page-head>

        <sfl-scoreboard
          *sflFeature="'FF_GAME_SCOREBOARD'"
          [aName]="v.a.name"
          [bName]="v.b.name"
          [a]="v.a.score"
          [b]="v.b.score"
          [aSub]="'1st draft · captain ' + v.a.captain"
          [bSub]="'2nd draft · captain ' + v.b.captain"
        />

        <div class="k-grid">
          <sfl-section
            *sflFeature="'FF_GAME_MVP'"
            flag="FF_GAME_MVP"
            [title]="'MVP · ' + v.mvp.length"
          >
            <ul class="k-list">
              @for (m of v.mvp; track m.id) {
                <li [attr.data-medal]="m.place">
                  @if (m.place) {
                    <sfl-icon
                      [class]="'medal medal-' + m.place"
                      [name]="'medal-' + m.place"
                      [size]="28"
                      [title]="m.medal + ' MVP'"
                    />
                    <span class="k-visually-hidden">{{ m.medal }} MVP</span>
                  }
                  <sfl-player-chip
                    class="k-grow"
                    [playerId]="m.id"
                    [name]="m.name"
                    [size]="40"
                    [bold]="true"
                  />
                </li>
              } @empty {
                <li class="k-muted">No MVP in this game.</li>
              }
            </ul>
            <p class="k-hint">
              Named by the organiser, and optional. From the season S26/27 an
              MVP gets a medal: gold, silver or bronze.
            </p>
          </sfl-section>

          <sfl-section
            *sflFeature="'FF_GAME_EVENTS'"
            flag="FF_GAME_EVENTS"
            title="Goals"
          >
            @if (v.timeline.length) {
              <ol
                class="k-list"
                aria-label="Goals in the order they were scored"
              >
                @for (e of v.timeline; track e.n) {
                  <li>
                    <b class="k-num">{{ e.score }}</b>
                    <sfl-badge>{{ e.team }}</sfl-badge>
                    <span class="k-grow">
                      {{ e.text }}
                      @if (e.assisters) {
                        <span class="k-muted">· {{ e.assisters }}</span>
                      }
                    </span>
                    @for (m of e.moments; track m) {
                      <sfl-badge tone="accent">{{ m }}</sfl-badge>
                    }
                  </li>
                }
              </ol>
              <p class="k-hint">
                Header ×2 · Penalty +1 · Assist +1 for the assister, +2 before a
                header · Own goal counts for the opponent, −1 for the author.
              </p>
            } @else {
              <ul class="k-list">
                @for (s of v.scorers; track s.id) {
                  <li>
                    <sfl-badge>{{ s.team }}</sfl-badge>
                    <span class="k-grow">{{ s.name }}</span>
                    <span class="k-small k-muted">{{ s.text }}</span>
                  </li>
                } @empty {
                  <li class="k-muted">No goals recorded.</li>
                }
              </ul>
              <p class="k-hint">
                The order of goals is not recorded for this game. Header ×2 ·
                Penalty +1 · Assist +1 for the assister · Own goal counts for
                the opponent, −1 for the author.
              </p>
            }
          </sfl-section>
        </div>

        <sfl-section
          *sflFeature="'FF_GAME_MAP'"
          flag="FF_GAME_MAP"
          title="Line-up map"
        >
          <!-- DUMMY (FF_GAME_MAP): positions on the pitch (x, y) are not stored (S10.38) -->
          <sfl-pitch [players]="lineup" />
          <p class="k-hint">
            The beach pitch in Jūrmala: the sea is on the north side, the dunes
            on the south side.
          </p>
        </sfl-section>

        <sfl-section
          *sflFeature="'FF_GAME_SQUADS'"
          flag="FF_GAME_SQUADS"
          title="Draft and squads"
        >
          <div class="k-grid">
            @for (s of v.squads; track s.title) {
              <div class="k-scroll">
                <h3>{{ s.title }}</h3>
                <table class="k-table">
                  <caption class="k-visually-hidden">
                    Squad {{ s.title }}
                  </caption>
                  <thead>
                    <tr>
                      <th>Player</th>
                      <th>Pos</th>
                      <th class="r">G+P</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of s.players; track p.id) {
                      <tr>
                        <td>
                          <a [routerLink]="['/players', p.id]">{{ p.name }}</a>
                          @if (p.captain) {
                            <sfl-badge tone="accent">C</sfl-badge>
                          }
                          @if (p.dual) {
                            <sfl-badge>Dual</sfl-badge>
                          }
                        </td>
                        <td>
                          <sfl-position-badge
                            [role]="p.pos"
                            [detail]="p.posDetail"
                            empty="–"
                          />
                        </td>
                        <td class="r">{{ p.goals }}+{{ p.assists }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </div>
        </sfl-section>

        @if (v.story) {
          <sfl-section
            *sflFeature="'FF_GAME_STORY'"
            flag="FF_GAME_STORY"
            title="Story of the game"
          >
            <p
              class="k-prose"
              style="white-space: pre-line"
            >
              {{ v.story }}
            </p>
          </sfl-section>
        }

        <sfl-section
          *sflFeature="'FF_GAME_MEDIA'"
          flag="FF_GAME_MEDIA"
          title="Photo"
        >
          <sfl-photo-grid
            [photos]="photos()"
            empty="No photos of this game yet."
          />
        </sfl-section>

        <sfl-section
          *sflFeature="'FF_GAME_COMMENTS'"
          flag="FF_GAME_COMMENTS"
          title="Comments"
        >
          @if (gameId(); as id) {
            <sfl-game-comments [gameId]="id" />
          }
        </sfl-section>
      }

      <div class="k-row k-between">
        @if (Number(number()) > 1) {
          <a
            class="k-link"
            [routerLink]="['/games/details', season(), Number(number()) - 1]"
          >
            ← Game {{ Number(number()) - 1 }}
          </a>
        } @else {
          <span></span>
        }
        <a
          class="k-link"
          [routerLink]="['/games/details', season(), Number(number()) + 1]"
        >
          Game {{ Number(number()) + 1 }} →
        </a>
      </div>
    </div>
  `,
})
export class GameBoardPageComponent {
  private readonly games = inject(GamesStore);
  private readonly players = inject(PlayersStore);
  /** The wizard is for an editor or the admin (ADR 0030). */
  private readonly auth = inject(AuthService);
  readonly canEdit = computed(() => this.auth.can('games.edit'));
  readonly season = input('');
  readonly number = input('');
  protected readonly Number = Number;
  protected readonly lineup = LINEUP;
  protected readonly loading = computed(
    () => this.games.loading() || this.players.loading(),
  );

  constructor() {
    effect(() => {
      const season = Number(this.season());
      if (season) {
        this.games.initGamesStore({ season });
      }
    });
  }

  private readonly mediaService = inject(MediaService);
  protected readonly gameId = computed(
    () =>
      this.games
        .gamesEntities()
        .find(g => g.number === Number(this.number()) && g.status !== 'furture')
        ?.id,
  );
  /** The photos of the game; loaded again when another game is opened. */
  protected readonly photos = toSignal(
    toObservable(this.gameId).pipe(
      switchMap(gameId =>
        gameId ? this.mediaService.find({ gameId }) : of([]),
      ),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  protected readonly view = computed(() => {
    const game = this.games
      .gamesEntities()
      .find(g => g.number === Number(this.number()) && g.status !== 'furture');
    if (!game) {
      return null;
    }
    const names = new Map(
      this.players.playersEntities().map(p => [p.id, p.nickname]),
    );
    const nameOf = (id: string) => names.get(id) ?? 'Unknown';
    const meta = game.metadata ?? {};
    // "Team <captain>" as the league says it, else its colour; BMW and HONDA stay in the data
    const labels = teamLabels(game, id => names.get(id));
    const teamName = (id: string | undefined) => (id && labels.get(id)) ?? '';
    const teamOfCaptain = (captainId: string) =>
      game.statistics.find(s => s.playerId === captainId)?.teamId;

    const squadOf = (teamId: string | undefined) =>
      game.statistics
        .filter(s => s.teamId === teamId)
        .map(s => ({
          id: s.playerId,
          name: nameOf(s.playerId),
          pos: s.position,
          posDetail: s.positionDetail,
          goals: s.goalsByFoot + s.goalsByHead + s.goalsByPenalty,
          assists: s.assists,
          captain: s.isCaptain,
          dual: s.isDual,
        }));
    const aTeam = teamOfCaptain(meta.captainFirstDraft) ?? game.teams[0]?.id;
    const bTeam =
      teamOfCaptain(meta.captainSecondDraft) ??
      game.teams.find(t => t.id !== aTeam)?.id;

    const scorers = game.statistics
      .filter(
        s =>
          s.goalsByFoot + s.goalsByHead + s.goalsByPenalty + s.goalsByOwn > 0,
      )
      .map(s => ({
        id: s.playerId,
        name: nameOf(s.playerId),
        team: teamName(s.teamId),
        text: [
          s.goalsByFoot && `${s.goalsByFoot} goal`,
          s.goalsByHead && `${s.goalsByHead} header`,
          s.goalsByPenalty && `${s.goalsByPenalty} penalty`,
          s.goalsByOwn && `${s.goalsByOwn} own goal`,
        ]
          .filter(Boolean)
          .join(' · '),
      }));

    // The goals in the order they were scored, with the score after each (S10.27):
    // a header weighs 2, an own goal counts for the team of the event
    let scoreA = 0;
    let scoreB = 0;
    // The first and the winning goal come from the order (GLOSSARY, S10.97)
    const moments = goalMoments(game.events ?? [], [aTeam ?? '', bTeam ?? '']);
    const timeline = (game.events ?? []).map((event, index) => {
      const weight = event.kind === 'head' ? 2 : 1;
      if (event.teamId === aTeam) scoreA += weight;
      else scoreB += weight;
      const kind = {
        goal: 'goal',
        head: 'header',
        penalty: 'penalty',
        own: 'own goal',
      }[event.kind];
      const assisters = event.assistIds.map(nameOf).join(', ');
      return {
        n: event.n,
        score: `${scoreA} : ${scoreB}`,
        team: teamName(event.teamId),
        text: `${nameOf(event.authorId)} · ${kind}`,
        moments: [
          ...(moments.first === index ? ['First goal'] : []),
          ...(moments.winning === index ? ['Winning goal'] : []),
        ],
        assisters: assisters
          ? `${event.kind === 'own' ? 'with' : 'assist'} ${assisters}${event.kind === 'head' ? ' (+2)' : ''}`
          : '',
      };
    });

    return {
      date: format(game.playedAt, 'EEEE, d MMMM yyyy'),
      timeline,
      published: game.status === 'published',
      a: {
        name: teamName(aTeam),
        score: meta.scoreFirstDraft ?? 0,
        captain: nameOf(meta.captainFirstDraft),
      },
      b: {
        name: teamName(bTeam),
        score: meta.scoreSecondDraft ?? 0,
        captain: nameOf(meta.captainSecondDraft),
      },
      // Gold, silver, bronze first (from S26/27, S10.101), then the MVPs without a medal
      mvp: ((meta.mvpListIds ?? []) as string[])
        .map(id => {
          const place =
            game.statistics.find(s => s.playerId === id && s.mvpPlace)
              ?.mvpPlace ?? null;
          return {
            id,
            name: nameOf(id),
            ini: initials(nameOf(id)),
            place,
            medal: place ? MVP_MEDAL_NAMES[place] : '',
          };
        })
        .sort((a, b) => (a.place ?? 9) - (b.place ?? 9)),
      scorers,
      squads: [
        { title: teamName(aTeam), players: squadOf(aTeam) },
        { title: teamName(bTeam), players: squadOf(bTeam) },
      ],
      story: game.description,
    };
  });
}
