import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FeatureService,
  PageLinkPipe,
  TeamNameComponent,
} from '@shared/ui/kit';
import { GameMvpsComponent, type GameCard } from '@entities/game';
import { CourseChartComponent } from './course-chart';
import { CourseLadderComponent } from './course-ladder';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { GAMES_TEXTS } from '../i18n';

/** How each game went, goal by goal (S10.181): the newest one large, with the names. */
@Component({
  selector: 'sfl-games-course',
  imports: [
    RouterLink,
    CourseChartComponent,
    CourseLadderComponent,
    GameMvpsComponent,
    PageLinkPipe,
    TeamNameComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
      gap: 12px;
    }
    a {
      display: grid;
      min-width: 0;
      border-radius: var(--sfl-radius);
      text-decoration: none;
    }
    a:hover {
      outline: 2px solid var(--sfl-text);
      outline-offset: 2px;
    }
    /* A board, dark in both themes; the outline of the link stays outside, on the page */
    .board {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
      padding: 16px;
      border-radius: inherit;
      background: var(--sfl-surface);
      color: var(--sfl-text);
    }
    .hero {
      grid-column: 1 / -1;
    }
    .hero .board {
      background: var(--sfl-score-bg);
    }
    .line {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 2px 12px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .line b {
      color: var(--sfl-text);
      font-weight: 600;
    }
    .versus {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 12px;
      font: 600 clamp(17px, 3vw, 34px) / 1.1 var(--sfl-font-head);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    .versus > :last-child {
      text-align: right;
    }
    .score {
      font-size: clamp(56px, 11vw, 104px);
      line-height: 1;
      white-space: nowrap;
    }
    .team {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
    }
    .team + .team {
      margin-top: -8px;
    }
    .team i {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 2px;
    }
    .team b {
      margin-left: auto;
      font: 700 var(--sfl-fs-h2-compact) / 1 var(--sfl-font-head);
    }
    .lost {
      color: var(--sfl-muted);
    }
    .how {
      grid-column: 1 / -1;
      margin: 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    sfl-game-mvps {
      margin-top: auto;
    }
  `,
  template: `
    @for (g of games(); track g.number; let first = $first) {
      <a
        data-course
        [class.hero]="first"
        [routerLink]="g.link | sflPage"
      >
        <span
          class="board"
          data-theme="dark"
        >
          <span class="line">
            <span>{{ league().game(g.number) }}, {{ g.date }}</span>
            <b>{{ g.draft ? t().draft : g.note }}</b>
          </span>
          @if (first) {
            <span class="versus">
              <sfl-team-name
                [style.color]="g.sides[0].color"
                [name]="g.sides[0].label"
                [person]="g.sides[0].captainId"
              />
              <span class="score">{{ g.score[0] }}:{{ g.score[1] }}</span>
              <sfl-team-name
                [style.color]="g.sides[1].color"
                [name]="g.sides[1].label"
                [person]="g.sides[1].captainId"
              />
            </span>
          }
          @if (ladder()) {
            <sfl-course-ladder
              [game]="g"
              [named]="first"
            />
          } @else {
            <sfl-course-chart
              [game]="g"
              [named]="first"
            />
          }
          @if (!first) {
            @for (s of g.sides; track $index) {
              <span
                class="team"
                [class.lost]="g.winner !== null && g.winner !== $index"
              >
                <i [style.background]="s.color"></i>
                <sfl-team-name
                  [name]="s.label"
                  [person]="s.captainId"
                />
                <b>{{ s.score }}</b>
              </span>
            }
          }
          <sfl-game-mvps [mvps]="g.mvps" />
        </span>
      </a>
      @if (first) {
        <p class="how">
          {{ ladder() ? t().course.ladder : t().course.how }}
        </p>
      }
    }
  `,
})
export class GamesCourseComponent {
  protected readonly t = GAMES_TEXTS;
  protected readonly league = LEAGUE_TEXTS;
  private readonly features = inject(FeatureService);
  /** The line of each team (S10.220); without the flag, the columns of the lead. */
  protected readonly ladder = computed(() =>
    this.features.isOn('FF_PUBLIC_GAMES_LADDER'),
  );
  /** Newest first. */
  readonly games = input.required<readonly GameCard[]>();
}
