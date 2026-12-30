import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameMvpsComponent, type GameCard } from '@entities/game';
import { GameCoverComponent } from '@entities/media';
import type { GameCover } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { HOME_TEXTS } from '../i18n';

/** The last game on the black board of the league (S10.199): the score, who scored, the MVPs. */
@Component({
  selector: 'sfl-home-last-game',
  imports: [GameCoverComponent, GameMvpsComponent, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-theme': 'dark' },
  styles: `
    :host {
      display: grid;
      gap: 20px;
      padding: 24px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
      color: var(--sfl-text);
    }
    /* To the very edges of the board */
    sfl-game-cover {
      --cover-ratio: 21 / 9;
      margin: -24px -24px 0;
      border-radius: var(--sfl-radius) var(--sfl-radius) 0 0;
    }
    /* The photo comes over it: it must not jump down (S10.232) */
    header.waits {
      visibility: hidden;
    }
    header,
    footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
    }
    header sfl-badge,
    footer a {
      margin-left: auto;
    }
    h2 {
      margin: 0;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .game {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 12px 28px;
    }
    .side {
      display: grid;
      gap: 6px;
    }
    .side:last-child {
      text-align: right;
      justify-items: end;
    }
    .team {
      display: flex;
      align-items: baseline;
      gap: 10px;
      font: 600 clamp(18px, 2.6vw, 30px) / 1.15 var(--sfl-font-head);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    .side:last-child .team {
      flex-direction: row-reverse;
    }
    .dot {
      flex: none;
      width: 0.4em;
      height: 0.4em;
      border-radius: 50%;
    }
    .scorers {
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    /* A phone: the score over the two teams */
    @media (max-width: 720px) {
      :host {
        padding: 16px;
        gap: 16px;
      }
      sfl-game-cover {
        --cover-ratio: 16 / 9;
        margin: -16px -16px 0;
      }
      .game {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: start;
        gap: 14px;
      }
      sfl-flip-digits {
        grid-area: 1 / 1 / 2 / 3;
        justify-self: center;
      }
    }
  `,
  template: `
    @if (game() && cover(); as c) {
      <sfl-game-cover
        sizes="(max-width: 1200px) 100vw, 1200px"
        [cover]="c"
        [eager]="true"
      />
    }
    <header [class.waits]="loading() && !failed()">
      <h2>{{ t().last.title }}</h2>
      @if (game(); as g) {
        <span class="k-small k-muted">
          {{ league().game(g.number) }} · {{ g.date }}
        </span>
        @if (g.note) {
          <sfl-badge tone="outline">{{ g.note }}</sfl-badge>
        }
      }
    </header>
    @if (game(); as g) {
      <div class="game">
        @for (s of g.sides; track $index; let second = $last) {
          @if (second) {
            <sfl-flip-digits
              [value]="g.score.join(':')"
              [label]="
                t().last.score(
                  g.sides[0].label,
                  g.score[0],
                  g.score[1],
                  g.sides[1].label
                )
              "
              [size]="64"
            />
          }
          <div class="side">
            <span class="team">
              <span
                class="dot"
                [style.background]="s.color"
              ></span>
              <sfl-team-name
                [name]="s.label"
                [person]="s.captainId"
              />
            </span>
            <span class="scorers">
              <sfl-people-text
                [text]="s.scorers || t().last.noGoals"
                [people]="s.scorerPeople"
              />
            </span>
          </div>
        }
      </div>
      <footer>
        <sfl-game-mvps [mvps]="g.mvps" />
        <a
          *sflPage="g.link"
          sflBtn
          [routerLink]="g.link"
        >
          {{ t().last.open }}
        </a>
      </footer>
    } @else if (failed()) {
      <sfl-state
        kind="error"
        [title]="t().last.failed"
        [text]="t().last.later"
      />
    } @else if (loading()) {
      <sfl-state
        kind="loading"
        [title]="t().last.loading"
      />
    } @else {
      <sfl-state
        [title]="t().last.empty"
        [text]="t().last.emptyText"
      />
    }
  `,
})
export class HomeLastGameComponent {
  readonly game = input<GameCard | null>(null);
  /** The preview of its album (S15.21). */
  readonly cover = input<GameCover>();
  readonly loading = input(false);
  readonly failed = input(false);
  protected readonly t = HOME_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
}
