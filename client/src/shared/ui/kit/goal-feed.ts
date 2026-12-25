import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PageLinkPipe } from './feature';
import { BadgeComponent } from './primitives';

/** A goal of the feed, ready to show: the page counts it, the feed only draws it. */
export interface GoalFeedRow {
  readonly n: number;
  /** The half of the goal when the half-time is known. */
  readonly half: 1 | 2 | null;
  /** The score after the goal. */
  readonly score: string;
  readonly team: string;
  readonly color: string;
  readonly author: string;
  readonly authorId: string;
  readonly kind: string;
  readonly assists: readonly string[];
  /** `assist`, `assists`, or `with` for the participants of an own goal. */
  readonly assistLabel: string;
  /** An assist before a header counts double (GLOSSARY: Передача). */
  readonly assistDouble: boolean;
  /** First goal, winning goal. */
  readonly moments: readonly string[];
  /** The points of the author for the goal, signed. */
  readonly delta: string;
}

export interface GoalFeedHalf {
  readonly title: string;
  readonly a: number;
  readonly b: number;
}

/**
 * The goals of a game in the order they were scored (S10.150, the board `Game`): the score after
 * the goal, the team, the author and the kind, the assists, the points of the author. With the
 * half-time known the goals stand by halves, side by side where there is room.
 */
@Component({
  selector: 'sfl-goal-feed',
  imports: [PageLinkPipe, BadgeComponent, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .halves {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
      gap: var(--sfl-gap) var(--sfl-gap-lg);
    }
    h3 {
      display: flex;
      justify-content: space-between;
      margin: 0;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .score {
      flex: 0 0 58px;
      font: 700 22px var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .team {
      flex: 0 0 auto;
      min-width: 128px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
    }
    .team::before {
      content: '';
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--team);
    }
    .what {
      flex: 1 1 180px;
      min-width: 0;
    }
    .author {
      font-weight: 700;
    }
    .double {
      font-weight: 700;
      color: var(--sfl-accent);
    }
    .delta {
      min-width: 24px;
      text-align: right;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--sfl-pos);
    }
    .delta.zero {
      color: var(--sfl-muted);
    }
    .delta.minus {
      color: var(--sfl-neg);
    }
    /* A phone: the score, the team and the points, then who scored, then the marks */
    @media (max-width: 640px) {
      .delta {
        margin-left: auto;
      }
      .what,
      sfl-badge {
        order: 1;
      }
      .what {
        flex-basis: 100%;
      }
    }
  `,
  template: `
    @if (halves(); as hs) {
      <div
        class="halves"
        data-halves
      >
        @for (h of hs; track h.title; let i = $index) {
          <section [attr.aria-label]="h.title">
            <h3>
              {{ h.title }}
              <b class="k-num">{{ h.a }} : {{ h.b }}</b>
            </h3>
            <ng-container
              [ngTemplateOutlet]="list"
              [ngTemplateOutletContext]="{
                goals: byHalf()[i],
                label: 'Goals of the ' + h.title,
                empty: 'No goals in this half.',
              }"
            />
          </section>
        }
      </div>
    } @else {
      <ng-container
        [ngTemplateOutlet]="list"
        [ngTemplateOutletContext]="{
          goals: goals(),
          label: 'Goals in the order they were scored',
          empty: 'No goals recorded.',
        }"
      />
    }

    <ng-template
      #list
      let-goals="goals"
      let-label="label"
      let-empty="empty"
    >
      <ol
        class="k-list"
        [attr.aria-label]="label"
      >
        @for (g of asRows(goals); track g.n) {
          <li>
            <span class="score">{{ g.score }}</span>
            &ngsp;
            <span
              class="team"
              [style.--team]="g.color"
            >
              {{ g.team }}
            </span>
            &ngsp;
            <span class="what">
              <a
                class="author"
                [routerLink]="['/players', g.authorId] | sflPage"
              >
                {{ g.author }}
              </a>
              <span class="k-small k-muted">
                {{ g.kind }}
                @if (g.assists.length) {
                  · {{ g.assistLabel }} {{ g.assists.join(', ') }}
                }
              </span>
              @if (g.assistDouble) {
                &ngsp;
                <span
                  class="double k-small"
                  title="An assist before a header counts double"
                  data-double
                >
                  ×2
                  <span class="k-visually-hidden">counts double</span>
                </span>
              }
            </span>
            @for (m of g.moments; track m) {
              &ngsp;
              <sfl-badge tone="accent">{{ m }}</sfl-badge>
            }
            &ngsp;
            <span
              class="delta"
              title="Points of the author for the goal"
              [class.minus]="g.delta.startsWith('−')"
              [class.zero]="g.delta === '0'"
            >
              {{ g.delta }}
              <span class="k-visually-hidden">points for the author</span>
            </span>
          </li>
        } @empty {
          <li class="k-muted">{{ empty }}</li>
        }
      </ol>
    </ng-template>
  `,
})
export class GoalFeedComponent {
  readonly goals = input.required<readonly GoalFeedRow[]>();
  /** The two halves with their scores, when the half-time is known. */
  readonly halves = input<readonly GoalFeedHalf[] | null>(null);
  protected readonly byHalf = computed(() =>
    ([1, 2] as const).map(half => this.goals().filter(g => g.half === half)),
  );
  /** The context of a template has no type. */
  protected readonly asRows = (goals: unknown) =>
    goals as readonly GoalFeedRow[];
}

export interface GoalLegendItem {
  readonly term: string;
  readonly text: string;
}

/** What each goal gives, under the feed. */
@Component({
  selector: 'sfl-goal-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
    }
    b {
      color: var(--sfl-text);
    }
  `,
  template: `
    <ul aria-label="Legend">
      @for (l of items(); track l.term) {
        <li>
          <b>{{ l.term }}</b>
          {{ l.text }}
        </li>
      }
    </ul>
  `,
})
export class GoalLegendComponent {
  readonly items = input.required<readonly GoalLegendItem[]>();
}
