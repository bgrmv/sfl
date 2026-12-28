import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { mvpTally, seasonRecords } from '@sfl/domain';
import { KIT } from '@shared/ui/kit';
import { GameMvpsComponent, type GameCard } from '@entities/game';
import { GameCoverComponent, type GameCovers } from '@entities/media';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAMES_TEXTS } from '../i18n';

/** The height of the whole drawing without the score line, px; a goal takes its share of it. */
const PLOT = 300;
const GOAL = { min: 8, max: 26 };
const MVP_ROWS = 5;

/**
 * The season in goals (S10.181): a column per game, up the goals of the first draft, down those
 * of the second, each in the colour of its team. A press shows the game below; then the records
 * and the MVPs of the season.
 */
@Component({
  selector: 'sfl-games-season',
  imports: [RouterLink, GameCoverComponent, GameMvpsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px 32px;
    }
    .legend {
      margin: 0 0 8px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    /* A board, dark in both themes: a dimmed red on beige would be pink */
    .plot {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(31px, 76px);
      gap: 4px;
      overflow-x: auto;
      padding: 12px 4px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .game {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: none;
      color: var(--sfl-muted);
      font: 400 var(--sfl-fs-xs) / 1.25 var(--sfl-font-body);
      cursor: pointer;
    }
    .game:focus-visible {
      outline-offset: 1px;
    }
    .medal {
      display: flex;
      justify-content: center;
      height: 26px;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 2px;
      opacity: 0.6;
    }
    .game:hover .stack,
    .on .stack {
      opacity: 1;
    }
    .a {
      justify-content: flex-end;
    }
    .stack i {
      flex: none;
      border-radius: 2px;
    }
    .score {
      padding: 6px 0;
      border-radius: 2px;
      font: 600 var(--sfl-fs-h3) / 1.2 var(--sfl-font-head);
      color: var(--sfl-text);
    }
    .on .score {
      background: var(--sfl-text);
      color: var(--sfl-bg);
    }
    .on {
      color: var(--sfl-text);
    }
    .pick {
      display: flex;
      flex-direction: column;
      gap: 14px;
      align-self: start;
      padding: 16px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .pick sfl-game-cover {
      border-radius: var(--sfl-radius);
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 2px 12px;
      font-weight: 600;
    }
    .title span {
      color: var(--sfl-accent);
      font-size: var(--sfl-fs-sm);
    }
    .team {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 2px 12px;
    }
    .team strong {
      display: block;
      font: 600 var(--sfl-fs-h2-compact) / 1.2 var(--sfl-font-head);
      text-transform: uppercase;
    }
    .team small {
      display: block;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .team b {
      font: 700 46px / 1 var(--sfl-font-head);
    }
    ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
    }
    li {
      border-top: 1px solid var(--sfl-border);
    }
    .record,
    .mvp {
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 48px;
      padding: 8px 0;
      color: var(--sfl-text);
      text-decoration: none;
    }
    .record:hover strong {
      text-decoration: underline;
    }
    .record b {
      flex: none;
      width: 64px;
      font: 700 31px / 1 var(--sfl-font-head);
    }
    .record strong,
    .record small {
      display: block;
    }
    .record small {
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .mvp strong {
      flex: 1;
      min-width: 0;
    }
    .count {
      display: flex;
      align-items: center;
      gap: 5px;
      width: 44px;
      font: 600 var(--sfl-fs-h3) / 1 var(--sfl-font-head);
    }
    .zero {
      opacity: 0.35;
    }
    @media (min-width: 1000px) {
      :host {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }
      .season {
        grid-column: span 4;
      }
      .pick {
        grid-column: span 2;
      }
      .half {
        grid-column: span 3;
      }
      .game .score {
        font-size: var(--sfl-fs-h2-compact);
      }
    }
  `,
  template: `
    <section
      class="season"
      [attr.aria-label]="t().goals"
    >
      <p class="legend">
        {{ t().legend }}
      </p>
      <div
        #plot
        class="plot"
        data-theme="dark"
      >
        @for (g of games(); track g.number) {
          <button
            type="button"
            class="game"
            data-column
            [class.on]="g.number === picked()?.number"
            [attr.aria-pressed]="g.number === picked()?.number"
            [attr.aria-label]="name(g)"
            (click)="chosen.set(g.number)"
          >
            <span class="medal">
              @if (g.mvps[0]?.place === 1) {
                <sfl-mvp-medal
                  [place]="1"
                  [size]="24"
                  [decorative]="true"
                />
              }
            </span>
            <span
              class="stack a"
              [style.height.px]="size().a"
            >
              @for (n of blocks(g.score[0]); track n) {
                <i
                  [style.height.px]="size().goal"
                  [style.background]="g.sides[0].color"
                ></i>
              }
            </span>
            <span class="score">{{ g.score[0] }}:{{ g.score[1] }}</span>
            <span
              class="stack"
              [style.height.px]="size().b"
            >
              @for (n of blocks(g.score[1]); track n) {
                <i
                  [style.height.px]="size().goal"
                  [style.background]="g.sides[1].color"
                ></i>
              }
            </span>
            <span>{{ g.number }}</span>
          </button>
        }
      </div>
    </section>

    @if (picked(); as g) {
      <section
        class="pick"
        aria-live="polite"
        data-picked
      >
        @if (covers().get(g.id); as c) {
          <sfl-game-cover
            sizes="(max-width: 640px) 100vw, 600px"
            [cover]="c"
          />
        }
        <div class="title">
          {{ league().game(g.number) }}, {{ g.date }}
          <span>{{ g.draft ? t().draft : g.note }}</span>
        </div>
        @for (s of g.sides; track $index) {
          <div class="team">
            <sfl-icon
              name="crest"
              [size]="34"
              [style.color]="s.color"
            />
            <div>
              <sfl-team-name
                [name]="s.label"
                [person]="s.captainId"
              />
              <small>
                <sfl-people-text
                  [text]="s.scorers || t().noGoals"
                  [people]="s.scorerPeople"
                />
              </small>
            </div>
            <b>{{ s.score }}</b>
          </div>
        }
        <sfl-game-mvps [mvps]="g.mvps" />
        <a
          *sflPage="g.link"
          class="k-link"
          [routerLink]="g.link"
        >
          {{ t().open }}
        </a>
      </section>
    }

    @if (records().length) {
      <section
        class="half"
        data-records
      >
        <h2>{{ t().records }}</h2>
        <ul>
          @for (r of records(); track r.title) {
            <li>
              <a
                class="record"
                [routerLink]="r.game.link | sflPage"
              >
                <b>{{ r.game.score[0] }}:{{ r.game.score[1] }}</b>
                <span>
                  <strong>{{ r.title }}</strong>
                  <small>
                    {{
                      t().between(
                        r.game.sides[0].name,
                        r.game.sides[1].name,
                        r.game.number
                      )
                    }}
                  </small>
                </span>
              </a>
            </li>
          }
        </ul>
      </section>
    }
    @if (mvps().length) {
      <section
        class="half"
        data-tally
      >
        <h2>{{ medals() ? t().mvpMedals : t().mvpOfSeason }}</h2>
        <ul>
          @for (m of mvps(); track m.playerId) {
            <li class="mvp">
              <strong>
                <sfl-person-name
                  [of]="m.playerId"
                  [text]="m.name"
                />
              </strong>
              &ngsp;
              @if (medals()) {
                @for (n of m.medals; track $index) {
                  <span
                    class="count"
                    [class.zero]="!n"
                  >
                    <sfl-mvp-medal
                      [place]="places[$index]"
                      [size]="24"
                    />
                    {{ n }}
                  </span>
                }
              } @else {
                {{ t().times(m.total) }}
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class GamesSeasonComponent {
  protected readonly t = GAMES_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  /** The whole season, oldest first. */
  readonly games = input.required<readonly GameCard[]>();
  readonly covers = input<GameCovers>(new Map());
  protected readonly places = [1, 2, 3] as const;

  /** The newest game until another one is pressed; a new season starts over. */
  protected readonly chosen = linkedSignal<number | null>(
    () => this.games().at(-1)?.number ?? null,
  );
  protected readonly picked = computed(() =>
    this.games().find(g => g.number === this.chosen()),
  );

  private readonly plot = viewChild<ElementRef<HTMLElement>>('plot');
  constructor() {
    // A long season is wider than the screen: the newest games are in sight first
    afterRenderEffect(() => {
      const el = this.plot()?.nativeElement;
      if (el && this.games().length) el.scrollLeft = el.scrollWidth;
    });
  }

  protected readonly size = computed(() => {
    const most = (at: 0 | 1) =>
      Math.max(0, ...this.games().map(g => g.score[at]));
    const [a, b] = [most(0), most(1)];
    const goal = Math.min(
      GOAL.max,
      Math.max(GOAL.min, Math.floor(PLOT / Math.max(1, a + b)) - 2),
    );
    return { goal, a: a * (goal + 2), b: b * (goal + 2) };
  });

  protected blocks(goals: number): number[] {
    return Array.from({ length: goals }, (_, i) => i);
  }

  protected name(g: GameCard): string {
    const [a, b] = g.sides;
    return `${LEAGUE_TEXTS().game(g.number)}, ${g.date}: ${a.label} ${a.score}:${b.score} ${b.label}`;
  }

  protected readonly records = computed(() => {
    const t = GAMES_TEXTS();
    const r = seasonRecords(this.games());
    return [
      { title: t.biggestWin, game: r.biggestWin },
      { title: t.comeback, game: r.comeback },
      { title: t.highest, game: r.highestScore },
    ].flatMap(({ title, game }) => (game ? [{ title, game }] : []));
  });

  private readonly tally = computed(() => {
    const all = this.games().flatMap(g => g.mvps);
    const names = new Map(all.map(m => [m.id, m.name]));
    return mvpTally(all.map(m => ({ playerId: m.id, place: m.place }))).map(
      row => ({ ...row, name: names.get(row.playerId) }),
    );
  });
  protected readonly medals = computed(() =>
    this.tally().some(m => m.medals.some(n => n > 0)),
  );
  protected readonly mvps = computed(() => this.tally().slice(0, MVP_ROWS));
}
