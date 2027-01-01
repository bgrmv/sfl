import { UPSET_GAP, UPSET_MAX_EXPECTED } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { KIT } from '@shared/ui/kit';
import { forecastExample } from '../model/forecast-example';
import {
  DETAIL_BONUS,
  DETAIL_DECISIONS,
  DETAIL_HALVES,
  DETAIL_ISSUES,
  DETAIL_OUTCOMES,
  detailExamples,
} from '../model/scoring-details';
import { points } from '../model/scoring-short';

/** The part of «How points work» for organisers: what the long page said, in English (S10.196). */
@Component({
  selector: 'sfl-scoring-details',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sfl-gap-lg);
    }
    section {
      min-width: 0;
      scroll-margin-top: calc(var(--sfl-shell-top, 64px) + 12px);
    }
    section:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 4px;
    }
    p {
      margin: 0;
    }
    .k-table th,
    .k-table td {
      white-space: normal;
    }
    .k-table tbody th {
      padding: 10px 12px;
      border-top: 1px solid var(--sfl-border);
      border-bottom: 0;
      color: var(--sfl-text);
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      letter-spacing: 0;
      text-transform: none;
    }
    .num th,
    .num td {
      text-align: center;
    }
    .num th:first-child,
    .num .what {
      text-align: left;
    }
    .num th.first {
      text-align: center;
    }
    .num td:not(.what) {
      font-weight: 700;
      white-space: nowrap;
    }
    .examples .id {
      white-space: nowrap;
    }
    .pos {
      color: var(--sfl-pos);
    }
    .neg {
      color: var(--sfl-neg);
    }
    ul,
    ol {
      margin: 0;
    }
    .items {
      display: grid;
      padding: 0;
      list-style: none;
    }
    .items li {
      display: grid;
      gap: 4px;
      padding: 12px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .items li:first-child {
      border-top: 0;
      padding-top: 0;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
    }
    .code {
      font-family: var(--sfl-font-head);
      letter-spacing: 0.06em;
      color: var(--sfl-accent);
    }
    .steps {
      display: grid;
      gap: 6px;
      padding-left: 20px;
    }
    .teams {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
      gap: var(--sfl-gap-lg);
    }
    @media (max-width: 560px) {
      .k-table th,
      .k-table td,
      .k-table tbody th {
        padding: 8px 3px;
        letter-spacing: 0;
      }
      /* The numbers of the chosen system only: both do not fit a phone */
      .examples .other {
        display: none;
      }
    }
  `,
  template: `
    <section
      id="points-outcomes"
      tabindex="-1"
      aria-label="Outcomes"
    >
      <sfl-card title="Outcomes">
        <p>
          An outcome is what a game means for a player: W, D, L or “Injured”. It
          makes the record of the season, the win rate, the form (the last five
          outcomes) and the streaks. Every game counts as played.
        </p>
        <div class="k-scroll">
          <table class="k-table num">
            <caption class="k-visually-hidden">
              The bonus for the result in Positional
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  rowspan="2"
                >
                  Role
                </th>
                <th
                  scope="colgroup"
                  colspan="3"
                >
                  The whole game
                </th>
                <th
                  scope="colgroup"
                  colspan="3"
                >
                  One half
                </th>
              </tr>
              <tr>
                @for (part of ['game', 'half']; track part) {
                  <th
                    scope="col"
                    class="first"
                  >
                    W
                  </th>
                  <th scope="col">D</th>
                  <th scope="col">L</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (b of bonus; track b.role) {
                <tr [attr.data-bonus]="b.role">
                  <th scope="row">{{ b.title }}</th>
                  @for (v of b.game.concat(b.half); track $index) {
                    <td
                      [class.pos]="v > 0"
                      [class.neg]="v < 0"
                    >
                      {{ points(v) }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="k-small k-muted">
          In Ancient a result gives no points. Positional exists from S26/27:
          the seasons before it had no positions.
          <a
            *sflPage="'/compare/systems'"
            routerLink="/compare/systems"
          >
            Compare the two systems
          </a>
        </p>
        <div class="k-scroll">
          <table class="k-table">
            <caption class="k-visually-hidden">
              The outcome case by case
            </caption>
            <thead>
              <tr>
                <th scope="col">Case</th>
                <th scope="col">Ancient</th>
                <th scope="col">Positional</th>
              </tr>
            </thead>
            <tbody>
              @for (c of outcomes; track c.case) {
                <tr>
                  <th scope="row">
                    {{ c.case }}
                    @if (c.example !== '—') {
                      <span class="k-small k-muted">{{ c.example }}</span>
                    }
                  </th>
                  <td>{{ c.ancient }}</td>
                  <td>{{ c.positional }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </sfl-card>
    </section>

    <section
      id="points-halves"
      tabindex="-1"
      aria-label="Transfers, positions and injuries"
    >
      <sfl-card title="Transfers, positions and injuries">
        <ul class="items">
          @for (h of halves; track h.case) {
            <li>
              <strong>{{ h.case }}</strong>
              <span>
                <b>Ancient.</b>
                {{ h.ancient }}
              </span>
              <span>
                <b>Positional.</b>
                {{ h.positional }}
              </span>
            </li>
          }
        </ul>
      </sfl-card>
    </section>

    <section
      id="points-mvp"
      tabindex="-1"
      aria-label="MVP"
    >
      <sfl-card title="MVP">
        <p>
          The organiser names the MVP by hand; the best scorer does not become
          one automatically. From S26/27 it is a medal, gold, silver or bronze,
          one of each in a game, and a game is not confirmed without at least
          one. Before S26/27 it was a tick without a place, and there could be
          none. A medal gives no points in either system.
        </p>
      </sfl-card>
    </section>

    <section aria-label="Examples of the rules">
      <sfl-card title="Examples of the rules">
        <p class="k-small k-muted">
          The numbers H-01… are those of the rule book: any example can be
          checked on paper.
        </p>
        <div
          class="k-scroll"
          tabindex="0"
          role="region"
          aria-label="Table of the examples"
        >
          <table class="k-table num examples">
            <caption class="k-visually-hidden">
              Points, plus-minus and balance of each example
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  rowspan="2"
                >
                  No.
                </th>
                <th
                  scope="col"
                  rowspan="2"
                  class="what"
                >
                  What happened
                </th>
                <th
                  scope="colgroup"
                  colspan="3"
                  [class.other]="system() !== 'Ancient'"
                >
                  Ancient
                </th>
                <th
                  scope="colgroup"
                  colspan="3"
                  [class.other]="system() !== 'Positional'"
                >
                  Positional
                </th>
              </tr>
              <tr>
                @for (part of ['Ancient', 'Positional']; track part) {
                  <th
                    scope="col"
                    class="first"
                    [class.other]="system() !== part"
                  >
                    Points
                  </th>
                  <th
                    scope="col"
                    [class.other]="system() !== part"
                  >
                    ±
                  </th>
                  <th
                    scope="col"
                    [class.other]="system() !== part"
                  >
                    Balance
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (x of examples; track x.id) {
                <tr [attr.data-example]="x.id">
                  <th
                    scope="row"
                    class="id"
                  >
                    {{ x.id }}
                  </th>
                  <td class="what">{{ x.what }}</td>
                  @for (v of x.ancient; track $index) {
                    <td [class.other]="system() !== 'Ancient'">
                      {{ points(v) }}
                    </td>
                  }
                  @for (v of x.positional ?? [null, null, null]; track $index) {
                    <td [class.other]="system() !== 'Positional'">
                      {{ v === null ? '—' : points(v) }}
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      </sfl-card>
    </section>

    <section aria-label="Known differences">
      <sfl-card title="Known differences">
        <p class="k-small k-muted">
          Every number on the site is what the code counts now. First where the
          code and the rule differ, then what is correct but needs a word.
        </p>
        <ul class="items">
          @for (i of issues; track i.id) {
            <li [attr.data-issue]="i.id">
              <span class="head">
                <sfl-rule-mark [kind]="i.kind" />
                <span class="code">{{ i.id }}</span>
                <strong>{{ i.metric }}</strong>
                <sfl-badge tone="outline">{{ i.system }}</sfl-badge>
              </span>
              <span>{{ i.now }}</span>
              <span class="k-small k-muted">{{ i.why }}</span>
            </li>
          }
        </ul>
      </sfl-card>
    </section>

    <section aria-label="Decisions of 21 December 2026">
      <sfl-card title="Decisions of 21 December 2026">
        <ul class="items">
          @for (d of decisions; track d.question + d.system) {
            <li [attr.data-decision]="d.id">
              <span class="head">
                @if (d.id !== '—') {
                  <span class="code">{{ d.id }}</span>
                }
                <strong>{{ d.question }}</strong>
                <sfl-badge tone="outline">{{ d.system }}</sfl-badge>
              </span>
              <span>{{ d.decision }}</span>
            </li>
          }
        </ul>
      </sfl-card>
    </section>

    @let f = forecast();
    <section aria-label="The forecast and the real percent">
      <sfl-card title="The forecast and the real percent">
        <p>
          Before a game the squads give each team an expected percent; after it
          the points they made give the real one. Both lie on one curve, so they
          can be compared: 50% is equal. It counts by the previous season and
          the games played in this one, each game with the same weight, in each
          system on its own.
        </p>
        <ol class="steps">
          <li>
            <b>Exposure</b>
            is how much was played: a game is 1, a game with an injury 0.5. In
            this game a transfer is 0.5 for each team, an injury in the 1st half
            0.25, in the 2nd 0.75.
          </li>
          <li>
            <b>Strength of a player</b>
            = (points + 5·μ) / (exposure + 5), where μ is the points of the
            league for one unit of exposure. A newcomer equals the average.
          </li>
          <li>
            <b>Expected points of a team</b>
            = the sum of strength × share in this game.
          </li>
          <li>
            <b>Percent</b>
            = 100 / (1 + exp(−difference / D)), where D = {{ f.scale }} in
            {{ system() }}: a difference of D points gives 73%.
          </li>
        </ol>
        <p
          class="k-small"
          *sflFeature="'FF_PUBLIC_STATS_STRENGTH'"
        >
          The strength of every player is in the group “Strength” of
          <a [routerLink]="'/stats' | sflPage">Statistics</a>
          (the forecast takes the previous season and this one together).
        </p>
        <div class="teams">
          @for (t of f.teams; track t.name; let i = $index) {
            <div>
              <table class="k-table">
                <caption class="k-eyebrow">
                  {{ t.name }}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Player</th>
                    <th scope="col">Games · points</th>
                    <th scope="col">Strength × share</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of t.players; track p.name) {
                    <tr>
                      <th scope="row">{{ p.name }}</th>
                      <td>{{ p.known.games }} · {{ p.known.points }}</td>
                      <td>{{ p.strength.toFixed(2) }} × {{ p.share }}</td>
                    </tr>
                  }
                </tbody>
              </table>
              <p class="k-small">
                Expected {{ t.expectedPoints.toFixed(1) }} points,
                <b>{{ f.expected[i] }}%</b>
                · made {{ t.made }}, really
                <b>{{ f.real[i] }}%</b>
              </p>
            </div>
          }
        </div>
        <p class="k-small k-muted">
          The example is made up, μ = {{ f.mean }}. The forecast is saved with
          the game when it is published and knows only the games before it. When
          an earlier game is published or taken back, it is counted again.
        </p>
        <p
          class="k-small"
          data-testid="upset"
        >
          <b>An unexpected win</b>
          is a win of a team the forecast (by Ancient) gave {{ upsetMax }}% or
          less: the other team was {{ upsetGap }} points of percent ahead or
          more.
        </p>
      </sfl-card>
    </section>
  `,
})
export class ScoringDetailsComponent {
  protected readonly system = inject(RatingSystemStore).system;
  protected readonly bonus = DETAIL_BONUS;
  protected readonly outcomes = DETAIL_OUTCOMES;
  protected readonly halves = DETAIL_HALVES;
  protected readonly issues = DETAIL_ISSUES;
  protected readonly decisions = DETAIL_DECISIONS;
  protected readonly examples = detailExamples();
  protected readonly upsetGap = UPSET_GAP;
  protected readonly upsetMax = UPSET_MAX_EXPECTED;
  protected readonly forecast = computed(() => forecastExample(this.system()));
  protected readonly points = points;
}
