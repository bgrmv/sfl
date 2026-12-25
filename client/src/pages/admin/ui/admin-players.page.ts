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
import { Router, RouterLink } from '@angular/router';
import { SeasonStore } from '@entities/game';
import {
  PlayerChipComponent,
  PlayersService,
  PlayersStatsStore,
  pictureOf,
} from '@entities/player';
import { PlayerCreateButtonComponent } from '@features/player-create';
import { TableQuery } from '@shared/lib/table-query';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { FeatureService, KIT } from '@shared/ui/kit';
import { adminPlayerRows } from '../model/player-profile';

/**
 * Players of the admin (S10.106). LIVE (FF_ADMIN_PLAYERS): every player with the person
 * behind him and his numbers in the season of the menu; a row opens his card, where he
 * is changed, anonymized or deleted. No buttons in the rows.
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
      *sflFeature="'FF_ADMIN_PLAYERS'"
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
          <!-- Until FF_ADMIN_NEW_PLAYER is on in prod, players are created in the old dialog -->
          <sfl-player-create-button />
        }
      </sfl-page-head>
      <input
        class="k-input"
        style="max-width: 320px"
        aria-label="Search by nickname, name or number"
        placeholder="Search by nickname, name or number"
        [value]="q()"
        (input)="q.set($any($event.target).value)"
      />
      <sfl-card flag="FF_ADMIN_PLAYERS">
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
                    sflSortKey="nickname"
                    [query]="tq"
                  >
                    Player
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
                            [name]="p.nickname"
                            [deceased]="p.deceased"
                            [src]="pictureOf(p)"
                            [number]="p.no"
                            [size]="28"
                            [bold]="true"
                          />
                        </a>
                        @if (p.archived) {
                          <sfl-badge tone="muted">In the archive</sfl-badge>
                        }
                        @if (p.person || p.note) {
                          <span
                            class="ap-sub"
                            [attr.title]="p.note || null"
                          >
                            <sfl-person-name
                              [name]="p.who.name"
                              [nickname]="p.who.nickname"
                              [surname]="p.who.surname"
                            />
                            <span>
                              {{ p.person && p.note ? '· ' : '' }}{{ p.note }}
                            </span>
                          </span>
                        }
                      </div>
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
                      colspan="6"
                      class="k-muted"
                    >
                      No players match.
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
            season.
          </p>
        </div>
      </sfl-card>
    </div>
  `,
})
export class AdminPlayersPageComponent {
  protected readonly pictureOf = pictureOf;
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
    'Games:num',
    'Goals:num',
    'Assists:num',
    'MVP:num',
    'Points:num',
  ];
  private readonly features = inject(FeatureService);
  protected readonly newPlayerPage = computed(() =>
    this.features.isOn('FF_ADMIN_NEW_PLAYER'),
  );
  protected readonly seasonName = computed(() => seasonLabel(this.season()));
  protected readonly q = signal('');
  protected readonly tq = new TableQuery(
    [
      { key: 'nickname', label: 'Player', type: 'text' },
      { key: 'person', label: 'Name', type: 'text' },
      { key: 'no', label: 'Number', type: 'number' },
      { key: 'games', label: 'Games', type: 'number' },
      { key: 'goals', label: 'Goals', type: 'number' },
      { key: 'assists', label: 'Assists', type: 'number' },
      { key: 'mvp', label: 'MVP', type: 'number' },
      { key: 'pts', label: 'Points', type: 'number' },
    ],
    { key: 'pts', dir: 'desc' },
  );
  protected readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    const list = adminPlayerRows(
      this.store.playersEntities(),
      this.season(),
      this.system(),
    ).filter(
      p =>
        !q ||
        p.nickname.toLowerCase().includes(q) ||
        p.person.toLowerCase().includes(q) ||
        String(p.no) === q,
    );
    return this.tq.apply(list);
  });

  constructor() {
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
