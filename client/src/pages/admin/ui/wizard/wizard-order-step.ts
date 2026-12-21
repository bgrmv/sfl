import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import type { GameEventKind } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardOrderEditor } from '../../model/wizard-order-editor';
import { WizardState } from '../../model/wizard.state';

/**
 * Step 5 (board Order): the totals of the statistics are placed in time. The list on the right
 * holds the goals still to place; a placed goal opens as three choices: the team, the scorer,
 * the assists. The order is saved only when every goal and assist is placed (S10.27).
 */
@Component({
  selector: 'sfl-wizard-order-step',
  imports: [NgTemplateOutlet, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* The half-time divider (S10.104) */
    .wz-halftime-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    /* A quiet grey frame with slow stripes: seen, but not calling (owner 2026-12-21) */
    .wz-halftime {
      list-style: none;
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 6px 0;
      padding: 6px 8px 6px 14px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background:
        repeating-linear-gradient(
          -45deg,
          color-mix(in srgb, var(--sfl-muted) 14%, transparent) 0 6px,
          transparent 6px 12px
        ),
        var(--sfl-surface-2);
      background-size:
        34px 34px,
        auto;
      animation: wz-halftime-drift 6s linear infinite;
      color: var(--sfl-muted);
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    @keyframes wz-halftime-drift {
      to {
        background-position:
          34px 0,
          0 0;
      }
    }
    /* A goal still to place waits for a click: a bright piece of the border runs around it */
    .wz-place {
      border: 2px solid transparent;
      background:
        linear-gradient(var(--sfl-bg), var(--sfl-bg)) padding-box,
        conic-gradient(
            from var(--sfl-run-angle),
            var(--sfl-accent),
            transparent 25%,
            transparent 75%,
            var(--sfl-accent)
          )
          border-box,
        linear-gradient(var(--sfl-border), var(--sfl-border)) border-box;
      animation: wz-place-run 3s linear infinite;
    }
    @property --sfl-run-angle {
      syntax: '<angle>';
      inherits: false;
      initial-value: 0deg;
    }
    @keyframes wz-place-run {
      to {
        --sfl-run-angle: 360deg;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-halftime,
      .wz-place {
        animation: none;
      }
      .wz-place {
        border: 2px dashed var(--sfl-accent);
        background: var(--sfl-bg);
      }
    }

    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-head {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      align-items: flex-start;
      justify-content: space-between;
    }
    .wz-head p {
      flex: 1 1 360px;
      margin: 0;
      max-width: 72ch;
      color: var(--sfl-muted);
    }
    .wz-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(260px, 320px);
      gap: var(--sfl-gap-lg);
      align-items: start;
    }
    @media (max-width: 1099px) {
      .wz-layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .wz-seq,
    .wz-aside {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .wz-aside section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }

    /* the checks of the order */
    .wz-verify {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-verify li {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: var(--sfl-target);
      padding: 6px var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      font-size: var(--sfl-fs-sm);
    }
    .wz-verify li.ok {
      border-color: color-mix(in srgb, var(--sfl-accent) 50%, transparent);
    }
    .wz-verify li.ok > sfl-icon {
      color: var(--sfl-accent);
    }
    .wz-verify li.todo {
      color: var(--sfl-muted);
    }
    .wz-verify li.bad {
      border-color: var(--sfl-neg);
      background: color-mix(in srgb, var(--sfl-neg) 8%, transparent);
    }
    .wz-verify li.bad > sfl-icon {
      color: var(--sfl-neg);
    }

    /* the sequence */
    .wz-goals {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-goal {
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .wz-goal.open {
      border: 2px solid var(--sfl-accent);
    }
    .wz-goal-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px var(--sfl-gap);
      padding: 8px var(--sfl-gap);
    }
    .wz-n {
      display: inline-grid;
      place-content: center;
      width: 28px;
      height: 28px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .wz-score {
      display: inline-flex;
      gap: 6px;
      align-items: baseline;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .wz-score .before {
      color: var(--sfl-muted);
    }
    .wz-chip {
      padding: 2px 10px;
      border-radius: var(--sfl-radius-pill);
      background: var(--team);
      color: var(--sfl-on-accent);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-tools {
      display: inline-flex;
      gap: 4px;
      margin-left: auto;
    }
    .wz-moment {
      font-size: var(--sfl-fs-label);
      text-transform: uppercase;
      color: var(--sfl-accent);
    }
    .wz-who {
      display: flex;
      flex-wrap: wrap;
      gap: 6px var(--sfl-gap);
      align-items: center;
      padding: 0 var(--sfl-gap) 10px
        calc(var(--sfl-gap) + 28px + var(--sfl-gap));
      font-size: var(--sfl-fs-sm);
    }
    .wz-who .own {
      color: var(--sfl-neg);
    }
    .wz-assist {
      display: inline-flex;
      gap: 4px;
      align-items: center;
      color: var(--sfl-muted);
    }
    .wz-next {
      padding: 10px var(--sfl-gap);
      border: 1px dashed var(--sfl-chip);
      border-radius: var(--sfl-radius);
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }

    /* the editor of a goal */
    .wz-editor {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-gap);
      border-top: 1px solid var(--sfl-border);
      background: var(--sfl-surface-2);
    }
    .wz-choices {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: var(--sfl-gap);
    }
    .wz-choice {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .wz-choice legend,
    .wz-choice-title {
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 0;
      font-weight: 700;
    }
    .wz-step-no {
      display: inline-grid;
      place-content: center;
      width: 22px;
      height: 22px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      font-size: var(--sfl-fs-xs);
    }
    .wz-team-pick {
      position: relative;
      display: inline-flex;
      gap: 8px;
      align-items: center;
      min-height: var(--sfl-target);
      padding: 0 14px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      margin: 0;
      font-weight: 700;
    }
    .wz-team-pick[data-goal-team] {
      justify-self: start;
      width: fit-content;
      border-left: 4px solid var(--team);
    }
    .wz-team-pick sfl-icon {
      color: var(--team);
    }
    .wz-slot {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .wz-slot label {
      flex: 0 0 auto;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .wz-own-note {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-sm);
    }
    .wz-preview {
      display: flex;
      flex-wrap: wrap;
      gap: 8px var(--sfl-gap);
      justify-content: space-between;
      padding: 8px var(--sfl-gap);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      font-size: var(--sfl-fs-sm);
    }
    .wz-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
    }

    /* the list on the right */
    .wz-place {
      display: flex;
      gap: 10px;
      align-items: center;
      width: 100%;
      min-height: var(--sfl-target);
      padding: 8px 10px;
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .wz-place:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .wz-place small {
      display: block;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .wz-place .go {
      margin-left: auto;
      color: var(--sfl-accent);
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      white-space: nowrap;
    }
    .wz-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--sfl-fs-sm);
    }
    .wz-list li {
      display: flex;
      gap: 8px;
    }
    .wz-list .tick {
      color: var(--sfl-accent);
    }
    .wz-list .goal-no {
      margin-left: auto;
      color: var(--sfl-muted);
    }
    .wz-left {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border: 1px solid var(--sfl-accent);
      border-left-width: 4px;
      border-radius: var(--sfl-radius);
      background: color-mix(in srgb, var(--sfl-accent) 10%, transparent);
    }
    .wz-left-title {
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--sfl-accent);
      font-size: var(--sfl-fs-sm);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .wz-left ul {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-left li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      font-size: var(--sfl-fs-sm);
    }
    .wz-left-n {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .wz-rules {
      margin: 0;
      padding-left: 18px;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .wz-errors {
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--sfl-neg);
    }
  `,
  template: `
    <div class="wz-head">
      <p>
        The totals of the statistics say
        <em>who</em>
        scored and passed. Here you say
        <em>in which order</em>
        : place each goal, then choose who passed. Statistics and ratings do not
        depend on the order.
      </p>
      <sfl-segmented
        label="How to enter"
        [options]="w.orderModes()"
        [value]="w.orderMode()"
        (changed)="ed.setOrderMode($any($event))"
      />
    </div>

    @if (w.orderMode() === 'Skip, order unknown' && !w.halvesNeeded()) {
      <p class="k-callout">
        The order is unknown: the game page lists the goals without numbers.
        Choose "From totals" to place them.
      </p>
    } @else {
      <ul
        class="wz-verify"
        aria-label="Checks of the order"
      >
        @for (c of ed.verify(); track c.key) {
          <li
            [class.ok]="c.ok"
            [class.todo]="!c.ok && c.key !== 'people'"
            [class.bad]="!c.ok && c.key === 'people'"
            [attr.data-check]="c.key"
          >
            <sfl-icon
              [name]="ed.checkIcon[c.key]"
              [size]="18"
            />
            <span class="k-grow">{{ c.text }}</span>
            <span class="k-visually-hidden">
              {{ c.ok ? ', done' : ', not yet' }}
            </span>
          </li>
        }
      </ul>

      <div class="wz-layout">
        <section
          class="wz-seq"
          aria-labelledby="wz-seq-h"
        >
          <h3 id="wz-seq-h">
            Sequence · {{ w.events().length }} of
            {{ w.events().length + ed.goalsLeft() }} placed
          </h3>
          @if (w.halvesNeeded()) {
            <!-- The half-time divider (S10.104): required to publish from S26/27 -->
            <div
              class="wz-halftime-bar"
              role="group"
              aria-label="Half-time"
            >
              <b>Half-time</b>
              @if (w.halfTimeAfter() === null) {
                <span class="k-muted">not marked</span>
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  data-mark-halftime
                  (click)="w.moveHalfTime(1)"
                >
                  Mark the half-time
                </button>
              } @else {
                <span>
                  after {{ w.halfTimeAfter() }}
                  {{ w.halfTimeAfter() === 1 ? 'goal' : 'goals' }}
                </span>
              }
              @if (w.halfScores(); as hs) {
                <span class="k-muted">
                  1st half {{ hs[0] }} · 2nd half {{ hs[1] }}
                </span>
              }
            </div>
          }
          <ol
            class="wz-goals"
            aria-label="Goals in order"
            aria-live="polite"
          >
            @for (e of w.events(); track e.n; let i = $index) {
              @if (w.halvesNeeded() && w.halfTimeAfter() === i) {
                <ng-container *ngTemplateOutlet="halftime" />
              }
              <li
                class="wz-goal"
                [class.open]="ed.editing() === i"
                [style.--team]="w.teamColor(e.teamId)"
              >
                <div class="wz-goal-row">
                  <span class="wz-n">{{ e.n }}</span>
                  <span
                    class="wz-score"
                    [attr.aria-label]="
                      'Score changes from ' +
                      w.scoreText(i, false) +
                      ' to ' +
                      w.scoreText(i, true)
                    "
                  >
                    <span class="before">{{ w.scoreText(i, false) }}</span>
                    <span aria-hidden="true">→</span>
                    <span>{{ w.scoreText(i, true) }}</span>
                  </span>
                  <span class="wz-chip">{{ w.teamName(e.teamId) }}</span>
                  @if (w.momentOf(i); as moment) {
                    <span class="wz-moment">{{ moment }}</span>
                  }
                  <span class="wz-tools">
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [disabled]="i === 0"
                      [attr.aria-label]="'Move goal ' + e.n + ' up'"
                      (click)="ed.move(i, -1)"
                    >
                      ▲
                    </button>
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [disabled]="i === w.events().length - 1"
                      [attr.aria-label]="'Move goal ' + e.n + ' down'"
                      (click)="ed.move(i, 1)"
                    >
                      ▼
                    </button>
                    <button
                      sflBtn
                      size="sm"
                      type="button"
                      [variant]="ed.editing() === i ? 'primary' : 'ghost'"
                      [attr.aria-label]="'Edit goal ' + e.n"
                      [attr.aria-expanded]="ed.editing() === i"
                      [attr.aria-controls]="
                        ed.editing() === i ? 'wz-editor-' + e.n : null
                      "
                      (click)="ed.openGoal(i)"
                    >
                      {{ ed.editing() === i ? 'Editing' : 'Edit' }}
                    </button>
                    <button
                      sflBtn
                      size="sm"
                      variant="ghost"
                      type="button"
                      [attr.aria-label]="'Return goal ' + e.n + ' to the list'"
                      (click)="ed.removeGoal(i)"
                    >
                      ×
                    </button>
                  </span>
                </div>
                @if (ed.editing() !== i) {
                  <div class="wz-who">
                    <b>{{ w.nick(e.authorId) }}</b>
                    <span [class.own]="e.kind === 'own'">
                      {{ w.kindLabel[e.kind].toLowerCase() }}
                      @if (e.kind === 'head') {
                        ×2
                      }
                    </span>
                    @if (e.assistIds.length) {
                      <span class="k-muted">
                        {{ e.kind === 'own' ? 'involved:' : 'assists:' }}
                      </span>
                      @for (id of e.assistIds; track id) {
                        <span class="wz-assist">
                          <sfl-icon
                            name="assist"
                            [size]="14"
                          />
                          {{ w.nick(id) }}
                        </span>
                      }
                    }
                  </div>
                } @else {
                  <ng-container
                    *ngTemplateOutlet="editor; context: { $implicit: i }"
                  />
                }
              </li>
            }
            @if (
              w.halvesNeeded() &&
              w.events().length &&
              w.halfTimeAfter() === w.events().length
            ) {
              <ng-container *ngTemplateOutlet="halftime" />
            }
            @if (ed.editing() === w.events().length) {
              <li class="wz-goal open">
                <div class="wz-goal-row">
                  <span class="wz-n">{{ w.events().length + 1 }}</span>
                  <b>New goal</b>
                </div>
                <ng-container
                  *ngTemplateOutlet="
                    editor;
                    context: { $implicit: w.events().length }
                  "
                />
              </li>
            }
            @if (!ed.live() && w.toPlace().length) {
              <li class="wz-next">
                <b>Next goal.</b>
                Press a goal of the list: the team and the scorer come from the
                totals, then choose the assists.
              </li>
            }
          </ol>
          @if (w.orderErrors().length) {
            <ul
              class="wz-errors"
              aria-live="polite"
              aria-label="Problems of the order"
            >
              @for (v of w.orderErrors(); track v.path) {
                <li>! {{ v.message }}</li>
              }
            </ul>
          }
        </section>

        <aside class="wz-aside">
          @if (ed.live()) {
            <section aria-labelledby="wz-live-h">
              <h3 id="wz-live-h">Live scorer</h3>
              <button
                sflBtn
                type="button"
                [disabled]="ed.editing() !== null"
                (click)="ed.startNew()"
              >
                Add a goal
              </button>
              <p class="k-hint">
                Each goal adds to the totals of its scorer and assisters; a goal
                returned to the list takes them back.
              </p>
            </section>
          } @else {
            <section aria-labelledby="wz-pool-h">
              <h3 id="wz-pool-h">Goals to place · {{ ed.goalsLeft() }}</h3>
              @for (g of w.toPlace(); track g.authorId + g.kind + g.teamId) {
                <button
                  class="wz-place"
                  type="button"
                  [attr.aria-label]="
                    'Place ' +
                    w.nick(g.authorId) +
                    ' · ' +
                    w.kindLabel[g.kind].toLowerCase()
                  "
                  (click)="ed.placeNext(g)"
                >
                  <sfl-icon
                    [name]="g.kind === 'own' ? 'own-goal' : 'goal'"
                    [size]="20"
                  />
                  <span>
                    <b>{{ w.nick(g.authorId) }}</b>
                    · {{ w.kindLabel[g.kind].toLowerCase() }}
                    @if (g.left > 1) {
                      ×{{ g.left }}
                    }
                    <small>
                      {{ w.teamName(g.teamId) }} · +{{
                        g.kind === 'head' ? 2 : 1
                      }}
                      on the score
                    </small>
                  </span>
                  <span class="go">Place next</span>
                </button>
              } @empty {
                <p class="k-hint">
                  Every goal of the totals is placed. Change the totals on the
                  statistics step.
                </p>
              }
            </section>
          }
          <section aria-labelledby="wz-assists-h">
            <h3 id="wz-assists-h">
              Assists · {{ ed.assistsUsed().length }} of
              {{ ed.assistsTotal() }} used
            </h3>
            @if (ed.assistsLeft().length) {
              <div
                class="wz-left"
                role="status"
              >
                <span class="wz-left-title">
                  <sfl-icon
                    name="assist"
                    [size]="16"
                  />
                  Assists left to place
                </span>
                <ul>
                  @for (p of ed.assistsLeft(); track p.id) {
                    <li>
                      <b>{{ p.name }}</b>
                      <span class="wz-left-n">×{{ p.left }}</span>
                    </li>
                  }
                </ul>
              </div>
            }
            <ul class="wz-list">
              @for (u of ed.assistsUsed(); track $index) {
                <li>
                  <span
                    class="tick"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <b>{{ u.name }}</b>
                  <span class="goal-no">→ goal {{ u.goal }}</span>
                </li>
              }
            </ul>
          </section>
          <section aria-labelledby="wz-rules-h">
            <h3 id="wz-rules-h">Rules the form checks</h3>
            <ul class="wz-rules">
              <li>Scorers come only from the goals left in the totals.</li>
              <li>
                Up to 3 assists per goal, all from the scoring team, none of
                them the scorer.
              </li>
              <li>
                Own goal: its author plays for the other team; up to 4 involved
                players of the team it counts for.
              </li>
              <li>Each assist of the totals belongs to exactly one goal.</li>
              <li>
                A header moves the score by 2, an own goal counts for the
                opponent.
              </li>
              <li>
                The order is saved when every goal and assist is placed, or not
                at all.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    }

    <!-- The half-time divider as a line of the list (S10.114): it moves where it stands -->
    <ng-template #halftime>
      <li
        class="wz-halftime"
        data-halftime
      >
        <span class="k-grow">Half-time</span>
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          [disabled]="w.halfTimeAfter() === 0"
          aria-label="Move the half-time one goal up"
          (click)="w.moveHalfTime(-1)"
        >
          ▲
        </button>
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          [disabled]="w.halfTimeAfter() === w.events().length"
          aria-label="Move the half-time one goal down"
          (click)="w.moveHalfTime(1)"
        >
          ▼
        </button>
      </li>
    </ng-template>

    <ng-template
      #editor
      let-i
    >
      <div
        class="wz-editor"
        [id]="'wz-editor-' + (i + 1)"
      >
        <div class="wz-choices">
          <div class="wz-choice">
            <p class="wz-choice-title">
              <span class="wz-step-no">1</span>
              Team of the goal
            </p>
            <p
              class="wz-team-pick"
              data-goal-team
              [style.--team]="w.teamColor(ed.goalTeam())"
            >
              <sfl-icon
                name="crest"
                [size]="18"
              />
              {{
                ed.goalTeam()
                  ? w.teamName(ed.goalTeam())
                  : 'Known from the scorer'
              }}
            </p>
            <span class="k-hint">
              The scorer plays in one team of the draft: the team whose score
              goes up follows from him.
            </span>
          </div>

          <div class="wz-choice">
            <label
              class="wz-choice-title"
              for="wz-author"
            >
              <span class="wz-step-no">2</span>
              Who scored?
            </label>
            <select
              id="wz-author"
              class="k-select"
              (change)="ed.setScorer($any($event.target).value)"
            >
              <option
                value=""
                [selected]="!ed.goalAuthor()"
              >
                Choose the scorer
              </option>
              <optgroup
                [label]="
                  ed.live() ? 'Players of the team' : 'Players with goals left'
                "
              >
                @for (o of ed.scorerOptions(); track o.value) {
                  @if (!o.own) {
                    <option
                      [value]="o.value"
                      [selected]="o.value === ed.scorerValue()"
                    >
                      {{ o.label }}
                    </option>
                  }
                }
              </optgroup>
              <optgroup label="Own goal by an opponent">
                @for (o of ed.scorerOptions(); track o.value) {
                  @if (o.own) {
                    <option
                      [value]="o.value"
                      [selected]="o.value === ed.scorerValue()"
                    >
                      {{ o.label }}
                    </option>
                  }
                }
              </optgroup>
            </select>
            @if (ed.live() && ed.goalKind() !== 'own') {
              <label
                class="wz-choice-title"
                for="wz-kind"
              >
                Kind
              </label>
              <select
                id="wz-kind"
                class="k-select"
                (change)="ed.setKind($any($event.target).value)"
              >
                @for (k of kinds; track k) {
                  <option
                    [value]="k"
                    [selected]="k === ed.goalKind()"
                  >
                    {{ w.kindLabel[k] }}
                  </option>
                }
              </select>
            }
            <span class="k-hint">
              {{
                ed.live()
                  ? 'Any player of the team; the goal adds to his totals.'
                  : 'Only players with goals left in the totals; the kind comes from the totals.'
              }}
            </span>
          </div>

          <div class="wz-choice">
            <span class="wz-choice-title">
              <span class="wz-step-no">3</span>
              {{
                ed.goalKind() === 'own' ? 'Own goal or assist' : 'Who passed?'
              }}
            </span>
            @if (ed.goalKind() === 'own') {
              <span class="wz-own-note">
                <sfl-icon
                  name="own-goal"
                  [size]="16"
                />
                Own goal · no assist
              </span>
            }
            @for (slot of ed.passSlots(); track slot) {
              <div class="wz-slot">
                <label [for]="'wz-assist-' + slot">
                  {{ ed.goalKind() === 'own' ? 'Involved' : 'Assist' }}
                  {{ slot + 1 }}
                </label>
                <select
                  class="k-select"
                  [id]="'wz-assist-' + slot"
                  (change)="ed.setAssist(slot, $any($event.target).value)"
                >
                  <option
                    value=""
                    [selected]="!ed.goalAssists()[slot]"
                  >
                    No one
                  </option>
                  @for (o of ed.passOptions(); track o.id) {
                    <option
                      [value]="o.id"
                      [disabled]="
                        (!o.free && o.id !== ed.goalAssists()[slot]) ||
                        ed.takenElsewhere(slot, o.id)
                      "
                      [selected]="o.id === ed.goalAssists()[slot]"
                    >
                      {{ o.label }}
                    </option>
                  }
                </select>
              </div>
            }
            <span class="k-hint">
              {{
                ed.goalKind() === 'own'
                  ? 'Up to 4 involved players of the team the goal counts for, optional.'
                  : 'Up to 3 teammates with a free assist, not the scorer.'
              }}
            </span>
          </div>
        </div>

        @if (ed.goalPreview(); as preview) {
          <p class="wz-preview">
            <span>{{ preview }}</span>
            <span
              class="k-num"
              [hidden]="i >= w.events().length"
            >
              {{ w.scoreText(i, false) }} →
              {{ w.scoreText(i, true) }}
            </span>
          </p>
        }
        <div class="wz-actions">
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="ed.closeGoal()"
          >
            Cancel
          </button>
          <button
            sflBtn
            type="button"
            [disabled]="!ed.canAddGoal()"
            (click)="ed.saveGoal()"
          >
            Save goal {{ i + 1 }}
          </button>
        </div>
      </div>
    </ng-template>
  `,
})
export class WizardOrderStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly ed = inject(WizardOrderEditor);
  protected readonly kinds: GameEventKind[] = ['goal', 'head', 'penalty'];

  constructor() {
    this.ed.revalidate();
  }
}
