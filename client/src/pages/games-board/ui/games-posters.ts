import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import {
  GameMvpsComponent,
  type GameCard,
  type GameSide,
} from '@entities/game';
import { GameCoverComponent, type GameCovers } from '@entities/media';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAMES_TEXTS } from '../i18n';

/**
 * The games as posters (S10.181): the colour is the team that won, a draw has both. The newest
 * game takes the whole width with its scorers. A game with photos shows its preview (S15.21).
 */
@Component({
  selector: 'sfl-games-posters',
  imports: [RouterLink, GameCoverComponent, GameMvpsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 156px), 1fr));
      gap: 8px;
      container-type: inline-size;
    }
    a {
      display: grid;
      min-width: 0;
      border-radius: var(--sfl-radius);
      text-decoration: none;
    }
    /* A board, dark in both themes; the outline of the link stays outside, on the page */
    .board {
      display: flex;
      flex-direction: column;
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
    sfl-game-cover {
      --cover-ratio: 4 / 3;
    }
    .hero sfl-game-cover {
      --cover-ratio: 16 / 9;
    }
    .digits {
      font: 700 76px / 0.95 var(--sfl-font-head);
    }
    .name {
      font: 600 var(--sfl-fs-h3) / 1.15 var(--sfl-font-head);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    .lost .digits {
      opacity: 0.5;
    }
    .hero {
      grid-column: 1 / -1;
    }
    .halves {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
    .half {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      padding: 16px;
      background: var(--sfl-surface-2);
    }
    .half:last-child {
      align-items: flex-end;
      text-align: right;
    }
    .hero .digits {
      font-size: clamp(140px, 38cqw, 300px);
    }
    .hero .name {
      font-size: clamp(var(--sfl-fs-h2-compact), 4.5cqw, var(--sfl-fs-h1));
    }
    .scorers {
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      line-height: 1.4;
    }
    .field {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 8px;
      padding: 10px 12px;
    }
    .field > .when {
      display: flex;
      flex-wrap: wrap;
      grid-column: 1 / -1;
      justify-content: space-between;
      gap: 0 8px;
    }
    .field > :nth-child(odd):not(.when) {
      text-align: right;
    }
    .field .name {
      align-self: end;
      min-height: 2.3em;
      display: flex;
      align-items: flex-end;
    }
    .field .name:last-child {
      justify-content: flex-end;
    }
    .when {
      font-size: var(--sfl-fs-xs);
      font-weight: 600;
    }
    .foot {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
    }
    /* Beside posters with a picture the colour takes its place */
    .bare .field {
      flex: 1;
      align-content: space-between;
    }
    .bare .foot {
      flex: none;
    }
    .hero .foot {
      flex-flow: row wrap;
      align-items: center;
      gap: 8px 20px;
      padding: 14px 16px;
    }
    .note {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
      margin-top: auto;
    }
    .hero .note {
      margin: 0;
      font-size: var(--sfl-fs-h3);
      font-weight: 600;
      color: var(--sfl-text);
    }
    .hero .when {
      margin-left: auto;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    @media (min-width: 800px) {
      sfl-game-cover {
        --cover-ratio: 16 / 9;
      }
      .hero sfl-game-cover {
        --cover-ratio: 21 / 9;
      }
      :host {
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 12px;
      }
      .digits {
        font-size: 112px;
      }
      .field,
      .foot {
        padding: 14px 18px;
      }
      .field .name {
        min-height: 0;
        font-size: var(--sfl-fs-h2-compact);
      }
    }
    @container (min-width: 700px) {
      .half {
        padding: 24px 28px;
      }
    }
  `,
  template: `
    @for (g of games(); track g.number; let first = $first) {
      @if (first) {
        <a
          class="hero"
          data-poster
          [routerLink]="g.link | sflPage"
        >
          <span
            class="board"
            data-theme="dark"
          >
            @if (covers().get(g.id); as c) {
              <sfl-game-cover
                sizes="(max-width: 1200px) 100vw, 1200px"
                [cover]="c"
                [eager]="true"
              />
            }
            <span class="halves">
              @for (s of g.sides; track $index) {
                <span
                  class="half"
                  [style.background]="g.winner === $index ? s.color : null"
                  [style.color]="g.winner === $index ? s.ink : null"
                >
                  <sfl-team-name
                    class="name"
                    [name]="s.label"
                    [person]="s.captainId"
                  />
                  <span class="digits">{{ s.score }}</span>
                  <span class="scorers">
                    <sfl-people-text
                      [text]="s.scorers"
                      [people]="s.scorerPeople"
                    />
                  </span>
                </span>
              }
            </span>
            <span class="foot">
              <sfl-game-mvps [mvps]="g.mvps" />
              @if (g.note) {
                <span class="note">{{ g.note }}</span>
              }
              @if (g.draft) {
                <sfl-badge tone="outline">{{ t().draft }}</sfl-badge>
              }
              <span class="when">
                {{ league().game(g.number) }}, {{ g.date }}
              </span>
            </span>
          </span>
        </a>
      } @else {
        <a
          data-poster
          [routerLink]="g.link | sflPage"
        >
          <span
            class="board"
            [class.bare]="covers().size && !covers().get(g.id)"
            data-theme="dark"
          >
            @if (covers().get(g.id); as c) {
              <sfl-game-cover [cover]="c" />
            }
            <span
              class="field"
              [style.background]="field(g)"
              [style.color]="g.sides[g.winner ?? 0].ink"
            >
              <span class="when">
                <span>{{ g.date }}</span>
                <span>{{ league().game(g.number) }}</span>
              </span>
              @for (s of g.sides; track $index) {
                <span [class.lost]="lost(g, $index)">
                  <span class="digits">{{ s.score }}</span>
                </span>
              }
              @for (s of g.sides; track $index) {
                <span class="name">
                  <sfl-person-name
                    [of]="s.captainId"
                    [text]="s.name"
                  />
                </span>
              }
            </span>
            <span class="foot">
              <sfl-game-mvps [mvps]="g.mvps" />
              @if (g.draft) {
                <sfl-badge tone="outline">{{ t().draft }}</sfl-badge>
              }
              @if (g.note) {
                <span class="note">{{ g.note }}</span>
              }
            </span>
          </span>
        </a>
      }
    }
  `,
})
export class GamesPostersComponent {
  protected readonly t = GAMES_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  /** Newest first. */
  readonly games = input.required<readonly GameCard[]>();
  readonly covers = input<GameCovers>(new Map());

  protected lost(g: GameCard, at: number): boolean {
    return g.winner !== null && g.winner !== at;
  }

  protected field(g: GameCard): string {
    if (g.winner !== null) return g.sides[g.winner].color;
    const [a, b]: readonly GameSide[] = g.sides;
    return `linear-gradient(100deg, ${a.color} 0 49.5%, var(--sfl-bg) 49.5% 50.5%, ${b.color} 50.5%)`;
  }
}
