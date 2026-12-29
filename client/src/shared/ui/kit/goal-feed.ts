import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { PageLinkPipe } from './feature';
import { PersonNameComponent } from './person-name';
import { BadgeComponent } from './primitives';
import { ShirtComponent } from './shirt';

/** A goal of the feed, ready to show: the page counts it, the feed only draws it. */
export interface GoalFeedRow {
  readonly n: number;
  /** The half of the goal when the half-time is known. */
  readonly half: 1 | 2 | null;
  /** The team the goal counts for: 0 stands on the left, 1 on the right. */
  readonly side: 0 | 1;
  /** The score after the goal. */
  readonly score: string;
  readonly team: string;
  readonly color: string;
  readonly author: string;
  readonly authorId: string;
  readonly number: number | null;
  /** The colour of the author's shirt: of the other team at an own goal. */
  readonly shirt: string;
  readonly kind: string;
  /** Who touched it last before an own goal, or who was fouled before a penalty (S10.222). */
  readonly attacker?: { id: string; name: string } | null;
  readonly attackerLabel?: string;
  readonly assists: readonly { id: string; name: string }[];
  /** `assist`, `assists`, or `with` for the participants of an own goal. */
  readonly assistLabel: string;
  /** An assist before a goal after a header counts double (GLOSSARY: Передача). */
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
 * The goals of a game in the order they were scored (S10.150), one feed for both teams (S10.182,
 * item 7 of the design review): the score after the goal in the middle on the colour of the team,
 * the author on the side of his team with the kind, the assists and the points. The half-time,
 * when it is known, cuts the feed.
 */
@Component({
  selector: 'sfl-goal-feed',
  imports: [
    PageLinkPipe,
    BadgeComponent,
    PersonNameComponent,
    NgTemplateOutlet,
    RouterLink,
    ShirtComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 84px minmax(0, 1fr);
      gap: 16px;
      align-items: center;
      padding: 8px 0;
    }
    .score {
      grid-area: 1 / 2;
      padding: 4px 0;
      border-radius: var(--sfl-radius);
      background: var(--team);
      color: var(--sfl-on-team-red);
      font: 700 22px var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
      text-align: center;
      white-space: nowrap;
    }
    .goal {
      grid-area: 1 / 3;
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .left .goal {
      grid-area: 1 / 1;
      flex-direction: row-reverse;
      text-align: right;
    }
    .what {
      min-width: 0;
      overflow-wrap: break-word;
    }
    .what > * {
      display: block;
    }
    .author {
      font-weight: 700;
    }
    .double {
      font-weight: 700;
      color: var(--sfl-accent);
    }
    .marks {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }
    .left .marks {
      justify-content: flex-end;
    }
    .delta {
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
    h3 {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin: 8px 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    h3::before,
    h3::after {
      content: '';
      flex: 1;
      border-top: 1px solid var(--sfl-border);
    }
    h3 b {
      color: var(--sfl-text);
    }
    .empty {
      display: block;
      text-align: center;
    }
    @media (max-width: 640px) {
      li {
        grid-template-columns: minmax(0, 1fr) 60px minmax(0, 1fr);
        gap: 10px;
      }
      .score {
        font-size: 18px;
      }
      sfl-shirt {
        display: none;
      }
    }
  `,
  template: `
    @if (halves(); as hs) {
      <div data-halves>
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
                label: t().goals.ofHalf(h.title),
                empty: t().goals.noneInHalf,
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
          label: t().goals.inOrder,
          empty: t().goals.none,
        }"
      />
    }

    <ng-template
      #list
      let-goals="goals"
      let-label="label"
      let-empty="empty"
    >
      <ol [attr.aria-label]="label">
        @for (g of asRows(goals); track g.n) {
          <li
            [class.left]="g.side === 0"
            [attr.data-side]="g.side"
          >
            <span
              class="score"
              data-theme="dark"
              [style.--team]="g.color"
            >
              {{ g.score }}
            </span>
            <span class="goal">
              <sfl-shirt
                [color]="g.shirt"
                [number]="g.number"
                [size]="40"
              />
              <span class="what">
                <span>
                  <span class="k-visually-hidden">{{ g.team }}</span>
                  &ngsp;
                  <a
                    class="author"
                    [routerLink]="['/players', g.authorId] | sflPage"
                  >
                    <sfl-person-name
                      [of]="g.authorId"
                      [text]="g.author"
                    />
                  </a>
                  &ngsp;
                  <span
                    class="delta k-small"
                    [title]="t().goals.points"
                    [class.minus]="g.delta.startsWith('−')"
                    [class.zero]="g.delta === '0'"
                  >
                    {{ g.delta }}
                    <span class="k-visually-hidden">
                      {{ t().goals.forAuthor }}
                    </span>
                  </span>
                </span>
                <span class="k-small k-muted">
                  {{ g.kind }}
                  @if (g.attacker; as a) {
                    · {{ g.attackerLabel }}
                    <sfl-person-name
                      [of]="a.id"
                      [text]="a.name"
                      data-attacker
                    />
                  }
                  @if (g.assists.length) {
                    · {{ g.assistLabel }}
                    @for (a of g.assists; track a.id) {
                      <sfl-person-name
                        [of]="a.id"
                        [text]="a.name"
                      />
                      <span [textContent]="$last ? '' : ', '"></span>
                    }
                  }
                  @if (g.assistDouble) {
                    &ngsp;
                    <span
                      class="double"
                      [title]="t().goals.doubleHint"
                      data-double
                    >
                      ×2
                      <span class="k-visually-hidden">
                        {{ t().goals.double }}
                      </span>
                    </span>
                  }
                </span>
                @if (g.moments.length) {
                  &ngsp;
                  <span class="marks">
                    @for (m of g.moments; track m) {
                      <sfl-badge tone="outline">{{ m }}</sfl-badge>
                      &ngsp;
                    }
                  </span>
                }
              </span>
            </span>
          </li>
        } @empty {
          <li class="empty k-muted">{{ empty }}</li>
        }
      </ol>
    </ng-template>
  `,
})
export class GoalFeedComponent {
  protected readonly t = KIT_TEXTS;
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
    <ul [attr.aria-label]="t().goals.legend">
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
  protected readonly t = KIT_TEXTS;
  readonly items = input.required<readonly GoalLegendItem[]>();
}
