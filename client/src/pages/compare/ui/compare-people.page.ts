import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  PlayersService,
  PlayersStatsStore,
  allSeasons,
  rankingRows,
  signed,
  type RankingRow,
  PlayerHeaderComponent,
} from '@entities/player';
import { seasonKeyOf, seasonLabel } from '@shared/lib/season-label';
import {
  RatingSystemStore,
  systemOfSeason,
} from '@shared/store/rating-system.store';
import { type MetricKey } from '@shared/config/metric-catalog';
import { KIT } from '@shared/ui/kit';

/**
 * Compare two players. LIVE (FF_COMPARE_PEOPLE): numbers and form from PlayersStatsStore.
 * DUMMY: games together and against each other (`FF_COMPARE_TOGETHER`, needs the game history)
 * and the captains mode.
 */
@Component({
  selector: 'sfl-compare-people-page',
  imports: [PlayerHeaderComponent, ...KIT],
  providers: [PlayersService, PlayersStatsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="Compare"
        lead="Two players side by side: numbers, form, and the games they played with and against each other."
      >
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="swap()"
        >
          ⇄ Swap
        </button>
      </sfl-page-head>
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else {
        <div class="k-row">
          <sfl-segmented
            label="Season"
            [options]="seasons()"
            [value]="season()"
            (changed)="picked.set(seasonKeyOf($event))"
          />
          <sfl-system-switch [season]="key()" />
        </div>
        <div class="k-grid">
          @for (side of sides(); track side.key) {
            <sfl-card flag="FF_COMPARE_PEOPLE">
              <div class="k-field">
                <label [for]="side.key">{{ side.title }}</label>
                <select
                  [id]="side.key"
                  class="k-select"
                  (change)="choose(side.key, $any($event.target).value)"
                >
                  @for (r of rows(); track r.id) {
                    <option
                      [value]="r.id"
                      [selected]="r.id === side.row?.id"
                    >
                      {{ r.name }}
                    </option>
                  }
                </select>
              </div>
              @if (side.row; as r) {
                <sfl-player-header
                  [name]="r.name"
                  [accent]="side.key === 'a'"
                >
                  {{ r.no ? '№ ' + r.no : '' }}
                </sfl-player-header>
              }
            </sfl-card>
          }
        </div>

        @if (a() && b()) {
          <sfl-card
            flag="FF_COMPARE_PEOPLE"
            title="Numbers"
          >
            <table class="k-table">
              <caption class="k-visually-hidden">
                Numbers of two players
              </caption>
              <tbody>
                @for (r of table(); track r.t) {
                  <tr>
                    <td class="r">
                      <b [style.color]="r.a > r.b ? 'var(--sfl-accent)' : ''">
                        {{ r.fa }}
                      </b>
                    </td>
                    <td
                      style="text-align: center"
                      class="k-muted"
                    >
                      {{ r.t }}
                      <sfl-metric-hint [metric]="r.metric" />
                    </td>
                    <td>
                      <b [style.color]="r.b > r.a ? 'var(--sfl-accent)' : ''">
                        {{ r.fb }}
                      </b>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <p class="k-hint">
              The leader of each row is in accent; equal numbers have no leader.
            </p>
          </sfl-card>
          <div class="k-grid">
            <sfl-card
              flag="FF_COMPARE_PEOPLE"
              title="Form"
            >
              <div class="k-row">
                <b>{{ a()!.name }}</b>
                <sfl-form-dots [form]="a()!.form" />
              </div>
              <div class="k-row">
                <b>{{ b()!.name }}</b>
                <sfl-form-dots [form]="b()!.form" />
              </div>
            </sfl-card>
            <sfl-card
              *sflFeature="'FF_COMPARE_TOGETHER'"
              flag="FF_COMPARE_TOGETHER"
              title="Together and against each other"
            >
              <!-- DUMMY (FF_COMPARE_TOGETHER): needs the squads of every game to count meetings -->
              <div class="k-grid-sm">
                <sfl-stat
                  label="Games"
                  [value]="9"
                />
                <sfl-stat
                  label="A wins"
                  [value]="4"
                />
                <sfl-stat
                  label="Draws"
                  [value]="2"
                />
                <sfl-stat
                  label="B wins"
                  [value]="3"
                />
              </div>
            </sfl-card>
          </div>
        } @else {
          <sfl-state
            title="Two players are needed"
            text="Players appear in the lists once they have published games in the season. Try another season."
          />
        }
      }
    </div>
  `,
})
export class ComparePeoplePageComponent {
  private readonly store = inject(PlayersStatsStore);
  protected readonly loading = this.store.loading;
  private readonly chosen = inject(RatingSystemStore).system;
  /** The system of the season shown: ANCIENT before S26/27 (S10.127). */
  protected readonly system = computed(() =>
    systemOfSeason(this.chosen(), this.key()),
  );
  protected readonly seasonKeyOf = seasonKeyOf;
  protected readonly picked = signal<string | null>(null);
  private readonly chosenA = signal<string | null>(null);
  private readonly chosenB = signal<string | null>(null);

  private readonly keys = computed(() => [
    ...allSeasons(this.store.playersEntities()),
    'all',
  ]);
  protected readonly seasons = computed(() => this.keys().map(seasonLabel));
  protected readonly key = computed(() => this.picked() ?? this.keys()[0]);
  protected readonly season = computed(() => seasonLabel(this.key()));

  protected readonly rows = computed(() =>
    rankingRows(this.store.playersEntities(), this.key(), this.system()),
  );
  protected readonly a = computed(
    () =>
      this.rows().find(r => r.id === this.chosenA()) ?? this.rows()[0] ?? null,
  );
  protected readonly b = computed(
    () =>
      this.rows().find(r => r.id === this.chosenB()) ??
      this.rows().find(r => r.id !== this.a()?.id) ??
      null,
  );
  protected readonly sides = computed(() => [
    { key: 'a', title: 'Player A', row: this.a() },
    { key: 'b', title: 'Player B', row: this.b() },
  ]);

  protected readonly table = computed(() => {
    const a = this.a();
    const b = this.b();
    if (!a || !b) {
      return [];
    }
    const row = (
      t: string,
      metric: MetricKey,
      pick: (r: RankingRow) => number,
      fmt: (n: number) => string = String,
    ) => ({
      t,
      metric,
      a: pick(a),
      b: pick(b),
      fa: fmt(pick(a)),
      fb: fmt(pick(b)),
    });
    return [
      row('Points', 'points', r => r.pts),
      row('Days', 'games', r => r.days),
      row('Goals', 'goals', r => r.goals),
      row('Assists', 'assists', r => r.assists),
      row('MVP', 'mvp', r => r.mvp),
      row('+/−', 'plusMinus', r => r.pm, signed),
      row('Balance', 'balance', r => r.lr, signed),
    ];
  });

  choose(side: string, id: string) {
    (side === 'a' ? this.chosenA : this.chosenB).set(id);
  }
  swap() {
    const a = this.a()?.id ?? null;
    this.chosenA.set(this.b()?.id ?? null);
    this.chosenB.set(a);
  }
}
