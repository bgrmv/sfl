import { steadyLoading } from '@shared/ui/kit';
import { seasonLabel } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { SeasonStore } from '@entities/game';
import {
  PlayerChipComponent,
  PlayersService,
  PlayersStatsStore,
} from '@entities/player';
import { PlayerCreateButtonComponent } from '@features/player-create';
import { toResult } from '@shared/api/to-result';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import {
  activeSince,
  inView,
  leaguePlayers,
  PLAYER_VIEWS,
  type PlayerView,
} from '../model/player-list';

/**
 * Players of the admin (S10.106). LIVE (FF_ADMIN_PAGE_PLAYERS): every player with the person
 * behind him and his numbers in the season of the menu; a row opens his card, where he
 * is changed, anonymized or archived. No buttons in the rows. The views, the position, the
 * captain, the account and the status are of S10.184 (`model/player-list.ts`).
 */
@Component({
  selector: 'sfl-admin-players-page',
  imports: [
    PlayerChipComponent,
    PlayerCreateButtonComponent,
    RouterLink,
    ...KIT,
  ],
  providers: [PlayersService, PlayersStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    tbody tr {
      cursor: pointer;
    }
    tbody tr:hover {
      background: var(--sfl-surface-2);
    }
    .ap-who {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .ap-who a {
      display: flex;
      align-items: center;
      gap: 8px;
      color: inherit;
      text-decoration: none;
    }
    .ap-who a:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .ap-sub {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      max-width: 18em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ap-zero {
      color: var(--sfl-muted);
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_PLAYERS'"
    >
      <sfl-page-head
        title="Players"
        [lead]="
          'The footballers of the league and their numbers in ' +
          seasonName() +
          '. Open a player to change him.'
        "
      >
        @if (newPlayerPage()) {
          <a
            *sflPage="'/admin/players/new'"
            sflBtn
            routerLink="/admin/players/new"
          >
            Add player
          </a>
        } @else {
          <!-- Until FF_ADMIN_PAGE_NEW_PLAYER is on in prod, players are created in the old dialog -->
          <sfl-player-create-button />
        }
      </sfl-page-head>
      <input
        class="k-input"
        style="max-width: 320px"
        aria-label="Search by name, nickname or number"
        placeholder="Search by name, nickname or number"
        [value]="q()"
        (input)="q.set($any($event.target).value)"
      />
      <div class="k-row">
        <sfl-segmented
          label="Players shown"
          [options]="views"
          [value]="view()"
          (changed)="view.set($any($event))"
        />
        @if (!loading()) {
          <span
            class="k-small k-muted"
            role="status"
          >
            {{ rows().length }} of {{ everybody().length }} players
          </span>
        }
      </div>
      <sfl-card flag="FF_ADMIN_PAGE_PLAYERS">
        <sfl-filter-bar [query]="tq" />
        @if (loading()) {
          <sfl-state
            kind="loading"
            title="Loading players…"
            [rows]="8"
            [columns]="skeletonColumns"
          />
        } @else {
          <div class="k-scroll">
            <table class="k-table">
              <caption class="k-visually-hidden">
                Players of the league, season {{ seasonName() }}
              </caption>
              <thead>
                <tr>
                  <th
                    sflSortKey="name"
                    [query]="tq"
                  >
                    Player
                  </th>
                  <th
                    sflSortKey="positionCode"
                    [query]="tq"
                  >
                    Position
                  </th>
                  <th
                    sflSortKey="captained"
                    [query]="tq"
                  >
                    Captain
                  </th>
                  <th
                    sflSortKey="account"
                    [query]="tq"
                  >
                    Account
                  </th>
                  <th
                    sflSortKey="status"
                    [query]="tq"
                  >
                    Status
                  </th>
                  <th
                    sflSortKey="games"
                    [query]="tq"
                    class="r"
                  >
                    Games
                  </th>
                  <th
                    sflSortKey="goals"
                    [query]="tq"
                    class="r"
                  >
                    Goals
                  </th>
                  <th
                    sflSortKey="assists"
                    [query]="tq"
                    class="r"
                  >
                    Assists
                  </th>
                  <th
                    sflSortKey="mvp"
                    [query]="tq"
                    class="r"
                  >
                    MVP
                  </th>
                  <th
                    sflSortKey="pts"
                    [query]="tq"
                    class="r"
                  >
                    Points
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (p of rows(); track p.id) {
                  <tr
                    [attr.data-id]="p.id"
                    (click)="open(p.id)"
                  >
                    <td>
                      <div class="ap-who">
                        <a [routerLink]="['/admin/players', p.id] | sflPage">
                          <sfl-player-chip
                            [person]="p.id"
                            [name]="p.name"
                            [deceased]="p.deceased"
                            [src]="p.picture"
                            [letters]="p.letters"
                            [number]="p.no"
                            [size]="28"
                            [bold]="true"
                          />
                          @if (p.isNew) {
                            <sfl-badge
                              tone="outline"
                              title="The first five games in the league"
                            >
                              New
                            </sfl-badge>
                          }
                          @if (p.hidden) {
                            <sfl-badge
                              data-cell="hidden"
                              tone="muted"
                              title="The site does not show it to visitors"
                            >
                              {{ p.hidden }}
                            </sfl-badge>
                          }
                        </a>
                        @if (p.nickname || p.note) {
                          <span
                            class="ap-sub"
                            [attr.title]="p.note || null"
                          >
                            <sfl-person-name
                              [name]="p.who.name"
                              [nickname]="p.who.nickname"
                              [surname]="p.who.surname"
                              [text]="p.nickname"
                            />
                            &ngsp;
                            <span>
                              {{ p.nickname && p.note ? '· ' : '' }}{{ p.note }}
                            </span>
                          </span>
                        }
                      </div>
                    </td>
                    <td data-cell="position">
                      <sfl-position-badge
                        [role]="p.position"
                        [detail]="p.positionDetail"
                        empty="–"
                      />
                    </td>
                    <td data-cell="captain">
                      @if (p.captained) {
                        <span class="k-num">{{ p.captained }}</span>
                        {{ p.captained === 1 ? 'game' : 'games' }}
                      }
                      @if (p.entrant) {
                        <sfl-badge>Tournament</sfl-badge>
                      }
                    </td>
                    <td
                      data-cell="account"
                      [class.ap-zero]="p.account !== 'Google'"
                    >
                      {{ p.account }}
                    </td>
                    <td data-cell="status">
                      @if (p.status === 'Active') {
                        <sfl-badge tone="outline">Active</sfl-badge>
                      } @else if (p.status) {
                        <sfl-badge tone="muted">{{ p.status }}</sfl-badge>
                      }
                    </td>
                    <td
                      class="r k-num"
                      [class.ap-zero]="!p.games"
                    >
                      {{ p.games || '–' }}
                    </td>
                    <td class="r k-num">{{ p.games ? p.goals : '' }}</td>
                    <td class="r k-num">{{ p.games ? p.assists : '' }}</td>
                    <td class="r k-num">{{ p.games ? p.mvp : '' }}</td>
                    <td class="r k-num">
                      @if (p.games) {
                        <b>{{ p.pts }}</b>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td
                      colspan="10"
                      class="k-muted"
                    >
                      {{
                        view() === 'Active' && !active()
                          ? 'It is not known who played lately: open the page again.'
                          : 'No players match.'
                      }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <div class="k-row">
          <sfl-system-switch [season]="season()" />
          <p class="k-hint">
            Points in the {{ system() }} rating system. A dash: no games in this
            season. Captain: the games he captained in the season; Tournament:
            he plays the captains tournament, changed in his card. Active: a
            game in the last six months.
          </p>
        </div>
      </sfl-card>
    </div>
  `,
})
export class AdminPlayersPageComponent {
  private readonly store = inject(PlayersStatsStore);
  private readonly router = inject(Router);
  protected readonly season = inject(SeasonStore).season;
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.season()),
  );
  protected readonly loading = steadyLoading(this.store.loading);
  /** The head of the table, so its skeleton has the same columns. */
  protected readonly skeletonColumns = [
    'Player:person',
    'Position',
    'Captain',
    'Account',
    'Status',
    'Games:num',
    'Goals:num',
    'Assists:num',
    'MVP:num',
    'Points:num',
  ];
  private readonly features = inject(FeatureService);
  protected readonly newPlayerPage = computed(() =>
    this.features.isOn('FF_ADMIN_PAGE_NEW_PLAYER'),
  );
  protected readonly seasonName = computed(() => seasonLabel(this.season()));
  protected readonly q = signal('');
  protected readonly tq = new TableQuery(
    [
      { key: 'name', label: 'Player', type: 'text' },
      { key: 'nickname', label: 'Nickname', type: 'text' },
      { key: 'no', label: 'Number', type: 'number' },
      { key: 'positionCode', label: 'Position', type: 'text' },
      { key: 'captained', label: 'Games as captain', type: 'number' },
      {
        key: 'account',
        label: 'Account',
        type: 'choice',
        options: ['Google', 'Not signed in yet', 'None'],
      },
      {
        key: 'status',
        label: 'Status',
        type: 'choice',
        options: ['Active', 'Rare', 'In the archive', 'Passed away'],
      },
      { key: 'games', label: 'Games', type: 'number' },
      { key: 'goals', label: 'Goals', type: 'number' },
      { key: 'assists', label: 'Assists', type: 'number' },
      { key: 'mvp', label: 'MVP', type: 'number' },
      { key: 'pts', label: 'Points', type: 'number' },
    ],
    { key: 'pts', dir: 'desc' },
  );
  protected readonly views = PLAYER_VIEWS;
  protected readonly view = signal<PlayerView>('All');
  /** Who played in the last six months: the server says it with the statistics (S10.30). */
  protected readonly active = signal<ReadonlySet<string> | null>(null);
  protected readonly everybody = computed(() =>
    leaguePlayers(
      this.store.playersEntities(),
      this.season(),
      this.system(),
      this.active(),
    ),
  );
  protected readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    const list = this.everybody()
      .filter(p => inView(p, this.view()))
      .filter(
        p =>
          !q ||
          [p.name, p.nickname, `${p.who.name} ${p.who.surname}`].some(text =>
            text.toLowerCase().includes(q),
          ) ||
          String(p.no) === q,
      );
    return this.tq.apply(list);
  });

  constructor() {
    inject(PlayersService)
      .range({ from: activeSince(new Date()) })
      .pipe(toResult(), takeUntilDestroyed())
      .subscribe(result => {
        if (!result.ok) return;
        const lately = result.value.players.filter(p => p.active);
        this.active.set(new Set(lately.map(p => p.id)));
      });
    // Another season: the numbers are asked again, the table says it waits (slow networks)
    let first = true;
    effect(() => {
      this.season();
      if (first) {
        first = false;
        return;
      }
      untracked(() => this.store.load());
    });
  }

  protected open(id: string) {
    void this.router.navigate(['/admin/players', id]);
  }
}
