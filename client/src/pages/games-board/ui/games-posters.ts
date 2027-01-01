import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import {
  GameLookComponent,
  GameLookLabelComponent,
  GameMvpsComponent,
  type GameCard,
  type GameSide,
} from '@entities/game';
import { GameCoverComponent, type GameCovers } from '@entities/media';
import { percentText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAMES_TEXTS } from '../i18n';
import { HATCH, hatch } from '../model/hatch';

/**
 * The games as posters (S10.181, S15.30), all of one build, the main thing first: the photo with
 * the score on it, the teams and who scored, the MVPs, then the date. The half of the team that won
 * has its colour, in a draw both do; it goes up over the photo and breaks into stripes (S15.31).
 * The cards of a row share their lines (subgrid), so names stand level whatever the words are.
 */
@Component({
  selector: 'sfl-games-posters',
  imports: [
    RouterLink,
    GameCoverComponent,
    GameLookComponent,
    GameLookLabelComponent,
    GameMvpsComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
      gap: 16px;
      container-type: inline-size;
    }
    a {
      display: grid;
      grid-row: span 4;
      grid-template-rows: subgrid;
      row-gap: 0;
      min-width: 0;
      border-radius: var(--sfl-radius);
      text-decoration: none;
    }
    /* A board, dark in both themes; the outline of the link stays outside, on the page */
    .board {
      position: relative;
      display: grid;
      grid-row: 1 / -1;
      grid-template-rows: subgrid;
      grid-template-columns: minmax(0, 1fr);
      min-width: 0;
      border-radius: inherit;
      overflow: hidden;
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
    }
    a:hover {
      outline: 2px solid var(--sfl-text);
      outline-offset: 2px;
    }
    .stage {
      position: relative;
      display: grid;
      min-height: 172px;
    }
    sfl-game-cover {
      --cover-ratio: 4 / 3;
      --count-inset: 8px 8px auto auto;
    }
    .hatch {
      position: absolute;
      inset: 0;
    }
    /* The outline: the digits are read on any photo and on both colours */
    .score {
      position: absolute;
      inset: auto 0 4px;
      display: flex;
      justify-content: center;
      gap: 4px;
      font: 700 132px / 1 var(--sfl-font-head);
      color: #fff;
      -webkit-text-stroke: 10px var(--sfl-bg);
      paint-order: stroke fill;
      stroke-linejoin: round;
    }
    .colon {
      margin-top: -0.06em;
    }
    .score .lost {
      color: #bdb8a8;
    }
    .notes {
      position: absolute;
      top: 8px;
      left: 8px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
    }
    .note {
      padding: 3px 8px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      color: #fff;
      font: 600 var(--sfl-fs-xs) / 1.3 var(--sfl-font-body);
    }
    .teams {
      display: grid;
      grid-template: auto 1fr / repeat(2, minmax(0, 1fr));
    }
    /* A name of two lines at one side: the scorers still start level */
    .team {
      display: grid;
      grid-row: 1 / -1;
      grid-template-rows: subgrid;
      row-gap: 6px;
      min-width: 0;
      padding: 10px 14px 12px;
    }
    .team:last-child {
      text-align: right;
    }
    .name {
      font: 600 var(--sfl-fs-h3) / 1.2 var(--sfl-font-head);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    .scorers {
      font-size: var(--sfl-fs-sm);
      line-height: 1.4;
    }
    .scorers > * {
      display: block;
    }
    sfl-game-mvps {
      flex-direction: column;
      padding: 12px 14px;
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 12px;
      min-height: 44px;
      margin: 0 14px;
      padding: 8px 0;
      border-top: 1px solid var(--sfl-border);
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .hero {
      grid-column: 1 / -1;
    }
    .hero .name {
      font-size: var(--sfl-fs-h2-compact);
    }
    /* The newest game on a wide page: the photo at the left, the words at the right */
    @container (min-width: 800px) {
      .hero .board {
        grid-template: 1fr auto auto / minmax(0, 3fr) minmax(0, 2fr);
      }
      .hero .stage {
        grid-row: 1 / -1;
      }
      .hero sfl-game-cover {
        --cover-ratio: 16 / 10;
      }
      .hero .board > :not(.stage) {
        grid-column: 2;
      }
      .hero .score {
        inset-block-end: 16px;
        font-size: 232px;
        -webkit-text-stroke-width: 16px;
      }
      .hero .team {
        padding: 20px 24px;
      }
      .hero .name {
        font-size: var(--sfl-fs-h2);
      }
      .hero .scorers {
        font-size: inherit;
      }
      .hero sfl-game-mvps {
        padding: 20px 24px;
      }
      .hero .foot {
        margin: 0 24px;
      }
    }
  `,
  template: `
    @for (g of games(); track g.id; let first = $first) {
      <a
        data-poster
        [class.hero]="first"
        [routerLink]="g.link | sflPage"
      >
        <span
          class="board"
          data-theme="dark"
        >
          @let cover = covers().get(g.id);
          <span
            class="stage"
            [class.photo]="cover"
          >
            @if (cover) {
              <sfl-game-cover
                [cover]="cover"
                [eager]="first"
                [sizes]="first ? heroSizes : cardSizes"
              />
            }
            <span
              class="hatch"
              [style.background]="field(g, !!cover)"
            ></span>
            <sfl-game-look
              part="edges"
              [look]="g.look"
            />
            <span class="notes">
              <sfl-game-look-label [look]="g.look" />
              @if (g.note) {
                <span class="note">{{ g.note }}</span>
              }
              @if (g.upset; as percent) {
                <span
                  class="note"
                  data-upset
                >
                  {{ t().upset(asPercent(percent)) }}
                </span>
              }
            </span>
            <span class="score">
              <span [class.lost]="lost(g, 0)">{{ g.score[0] }}</span>
              <span class="colon">:</span>
              <span [class.lost]="lost(g, 1)">{{ g.score[1] }}</span>
            </span>
          </span>
          <span class="teams">
            @for (s of g.sides; track $index) {
              <span
                class="team"
                [style.background]="lost(g, $index) ? null : s.color"
                [style.color]="lost(g, $index) ? null : s.ink"
              >
                <span
                  class="name"
                  [style.color]="lost(g, $index) ? s.color : null"
                >
                  <sfl-person-name
                    [of]="s.captainId"
                    [text]="s.name"
                  />
                </span>
                @if (s.scorers) {
                  <span class="scorers">
                    @for (one of scorersOf(s); track $index) {
                      <sfl-people-text
                        [text]="one"
                        [people]="s.scorerPeople"
                      />
                    }
                  </span>
                }
              </span>
            }
          </span>
          <sfl-game-mvps [mvps]="g.mvps" />
          <span class="foot">
            <span>{{ league().game(g.number) }}, {{ g.date }}</span>
            @if (g.draft) {
              <sfl-badge tone="outline">{{ t().draft }}</sfl-badge>
            }
          </span>
          @if (g.look !== 'plain') {
            <sfl-game-look
              part="frame"
              [look]="g.look"
            />
          }
        </span>
      </a>
    }
  `,
})
export class GamesPostersComponent {
  protected readonly t = GAMES_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  /** Newest first. */
  readonly games = input.required<readonly GameCard[]>();
  readonly covers = input<GameCovers>(new Map());
  protected readonly heroSizes = '(max-width: 860px) 100vw, 720px';
  protected readonly cardSizes = '(max-width: 660px) 100vw, 400px';

  protected readonly asPercent = (n: number) => percentText(n / 100);

  protected lost(g: GameCard, at: number): boolean {
    return g.winner !== null && g.winner !== at;
  }

  /** One in a line: "Kris ×2 (1 header, 1 pen.)" keeps its own comma. */
  protected scorersOf({ scorers }: GameSide): string[] {
    return scorers.split(/, (?![^(]*\))/);
  }

  protected field(g: GameCard, photo: boolean): string {
    const [a, b] = g.sides;
    if (g.winner === null)
      return [a, b]
        .map((s, at) => hatch(s.color, at as 0 | 1, HATCH.draw))
        .join(', ');
    const look = photo ? HATCH.photo : HATCH.plain;
    return hatch(g.sides[g.winner].color, g.winner, look);
  }
}
