import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardTodos } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';
import { WizardCaptainsDuelComponent } from './wizard-captains-duel';
import { WizardStatsTableComponent } from './wizard-stats-table';

/**
 * Step 6 (board Review): the checks with what they found and a way to fix them, the MVPs,
 * the final table read only, the captains duel and what publishing changes. Confirm is the vote:
 * the creator's sends the game to review, another person's publishes it (S10.35, S10.142).
 */
@Component({
  selector: 'sfl-wizard-review-step',
  imports: [
    RouterLink,
    WizardStatsTableComponent,
    WizardCaptainsDuelComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .wz-medal-icon.m1 {
      color: var(--sfl-gold);
    }
    .wz-medal-icon.m2 {
      color: var(--sfl-silver);
    }
    .wz-medal-icon.m3 {
      color: var(--sfl-bronze);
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
    .wz-top {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(240px, 2fr);
      gap: var(--sfl-gap-lg);
      align-items: start;
    }
    @media (max-width: 1099px) {
      .wz-top {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .wz-box {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .wz-checks,
    .wz-mvps {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-checks li,
    .wz-mvps li {
      display: flex;
      gap: var(--sfl-gap);
      align-items: center;
      min-height: var(--sfl-target);
      padding: 8px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .wz-checks li:first-child,
    .wz-mvps li:first-child {
      border-top: 0;
    }
    .wz-mark {
      flex: none;
      display: inline-grid;
      place-content: center;
      width: 24px;
      height: 24px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      color: var(--sfl-muted);
      font-weight: 700;
    }
    .ok .wz-mark {
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wz-what {
      flex: 1 1 auto;
      min-width: 0;
    }
    .wz-what small {
      display: block;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .todo .wz-what > span {
      color: var(--sfl-muted);
    }
    .wz-mvps .kind {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .wz-mvps .source {
      margin-left: auto;
      padding: 2px 8px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      font-size: var(--sfl-fs-xs);
    }
    .wz-effects {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-effects li {
      padding: var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .wz-effects .value {
      font: 600 var(--sfl-fs-h2) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .wz-effects .label {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .wz-final {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .wz-goals {
      margin: 0;
      padding-left: 20px;
      font-size: var(--sfl-fs-sm);
      columns: 2 260px;
    }
    /* An assist before a head goal is worth 2 (GLOSSARY: Передача) */
    .wz-head-assist {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      margin-left: 2px;
      padding: 0 4px;
      border-radius: var(--sfl-radius);
      background: color-mix(in srgb, var(--sfl-accent) 14%, transparent);
      color: var(--sfl-accent);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      cursor: help;
    }
    .wz-blockers {
      border-color: var(--sfl-neg);
    }
    .wz-blockers ul {
      margin: 6px 0 0;
      padding-left: 18px;
    }
    .wz-delete {
      margin-left: auto;
      color: var(--sfl-neg);
    }
    .wz-danger {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      border-color: var(--sfl-neg);
    }
    .wz-danger p {
      margin: 0;
    }
    .wz-ready {
      animation: wz-glow 1.6s ease-out 1;
    }
    @keyframes wz-glow {
      from {
        box-shadow: 0 0 0 0
          color-mix(in srgb, var(--sfl-accent) 70%, transparent);
      }
      to {
        box-shadow: 0 0 0 10px transparent;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-ready {
        animation: none;
      }
    }
  `,
  template: `
    @if (w.blockers().length) {
      <section
        class="k-callout wz-blockers"
        role="status"
      >
        <b>Problems that block saving</b>
        <ul aria-label="Problems that block saving">
          @for (b of w.blockers(); track b) {
            <li>{{ b }}</li>
          }
        </ul>
      </section>
    }
    <div class="wz-top">
      <section
        class="wz-box"
        aria-labelledby="wz-checks-h"
      >
        <h3 id="wz-checks-h">Before publishing</h3>
        <ul
          class="wz-checks"
          aria-label="Checks"
        >
          @for (c of w.checks(); track c.text) {
            <li
              [class.ok]="c.ok"
              [class.todo]="!c.ok"
            >
              <span
                class="wz-mark"
                aria-hidden="true"
              >
                {{ c.ok ? '✓' : '○' }}
              </span>
              <span class="wz-what">
                <span>{{ c.text }}</span>
                <span class="k-visually-hidden">
                  {{ c.ok ? ', done' : ', not filled yet' }}
                </span>
                <small>{{ c.hint }}</small>
              </span>
              @if (!c.ok) {
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  [attr.aria-label]="'Fix: ' + c.text"
                  (click)="w.go(c.step)"
                >
                  Fix
                </button>
              }
            </li>
          }
          @if (todosOn) {
            <li
              data-check="todos"
              [class.ok]="!todos.open()"
              [class.todo]="!!todos.open()"
            >
              <span
                class="wz-mark"
                aria-hidden="true"
              >
                {{ todos.open() ? '○' : '✓' }}
              </span>
              <span class="wz-what">
                <span>The to-do list is done</span>
                <span class="k-visually-hidden">
                  {{ todos.open() ? ', not yet' : ', done' }}
                </span>
                <small>
                  {{
                    todos.open()
                      ? todos.open() +
                        ' open in "To check": the game is confirmed once every item is closed'
                      : 'Nothing open to check'
                  }}
                </small>
              </span>
            </li>
          }
        </ul>
      </section>
      <section
        class="wz-box"
        aria-labelledby="wz-mvp-h"
      >
        <h3 id="wz-mvp-h">MVP · {{ w.mvps().length }}</h3>
        <ul class="wz-mvps">
          @for (m of w.mvps(); track m.id) {
            <li [attr.data-medal]="m.place">
              @if (m.place) {
                <sfl-icon
                  [class]="'wz-medal-icon m' + m.place"
                  [name]="'medal-' + m.place"
                  [size]="20"
                />
                <span class="k-visually-hidden">
                  {{ w.medalNames[m.place] }}
                </span>
              }
              <b>{{ w.nick(m.id) }}</b>
              <span class="kind">{{ m.kind }}</span>
              <span class="source">{{ m.source }}</span>
            </li>
          } @empty {
            <li class="k-muted">No MVP: it is optional</li>
          }
        </ul>
        <p class="k-hint">
          @if (w.medals()) {
            From S26/27 an MVP gets a medal: gold, silver, bronze, one of each
            and all optional, on the statistics step.
          } @else {
            MVP is optional and given only by hand, on the statistics step.
          }
          The leaders by goals and by assists are shown there as a hint.
        </p>
      </section>
    </div>

    <section
      class="wz-box wz-final"
      aria-labelledby="wz-final-h"
    >
      <h3 id="wz-final-h">Final statistics · read only</h3>
      @if (w.teams().length === 2) {
        <sfl-scoreboard
          [aName]="w.teamName(w.teams()[0].id)"
          [bName]="w.teamName(w.teams()[1].id)"
          [a]="w.summary().score[0]"
          [b]="w.summary().score[1]"
          [aSub]="w.captainName(w.teams()[0].id)"
          [bSub]="w.captainName(w.teams()[1].id)"
        />
      }
      @if (w.chance(); as c) {
        <div
          class="wz-chance"
          aria-label="Win chance estimate"
          role="group"
        >
          <p class="k-row k-between">
            <b class="k-num">{{ w.teamName(w.teams()[0].id) }} {{ c.a }}%</b>
            <span class="k-muted">Win chance · estimate</span>
            <b class="k-num">{{ w.teamName(w.teams()[1].id) }} {{ c.b }}%</b>
          </p>
          <sfl-split-bar
            [a]="c.a"
            [b]="c.b"
            [aLabel]="w.teamName(w.teams()[0].id)"
            [bLabel]="w.teamName(w.teams()[1].id)"
          />
          <p class="k-hint">
            Win chance before the game, an estimate, not a bet: the points and
            games of the players in the chosen scoring system this season,
            pulled to the league average while a player has few games, plus a
            quarter of his last game; never below 25% or above 75%.
          </p>
        </div>
      }
      <div class="k-row k-between wz-system">
        <span class="k-muted">Points · {{ w.system() }} system</span>
        <sfl-system-switch [season]="w.game().season" />
      </div>
      <sfl-wizard-stats-table [readonly]="true" />
      @if (w.events().length) {
        <ol
          class="wz-goals"
          aria-label="Goals of the game"
        >
          @for (e of w.events(); track e.n; let i = $index) {
            <li>
              <b class="k-num">{{ w.scoreText(i, true) }}</b>
              {{ w.nick(e.authorId) }} ({{ w.kindLabel[e.kind].toLowerCase() }})
              @if (e.assistIds.length) {
                · assist
                @for (id of e.assistIds; track id; let last = $last) {
                  <span class="wz-assister">
                    {{ w.nick(id) }}
                    @if (w.isHeadAssist(e)) {
                      <span
                        class="wz-head-assist"
                        title="Assist to a head goal: 2 points"
                      >
                        <sfl-icon
                          name="goal-head"
                          [size]="14"
                        />
                        <span aria-hidden="true">×2</span>
                        <span class="k-visually-hidden">
                          assist to a head goal, 2 points
                        </span>
                      </span>
                    }
                  </span>
                  {{ last ? '' : ', ' }}
                }
              }
            </li>
          }
        </ol>
      }
    </section>

    <sfl-wizard-captains-duel />

    <section aria-labelledby="wz-effect-h">
      <h3 id="wz-effect-h">What publishing changes</h3>
      <ul class="wz-effects">
        @for (e of w.effects(); track e.label) {
          <li>
            <div class="value">{{ e.value }}</div>
            <div class="label">{{ e.label }}</div>
          </li>
        }
      </ul>
      <p class="k-small k-muted">
        The creator confirms the game and sends it to review; the confirmation
        of another person publishes it, and it counts in the ratings of the
        season and of the career. A published game returns to a draft only by a
        revoke with a reason.
      </p>
    </section>

    <div class="k-row">
      @if (w.canVote() && w.game().status !== 'published') {
        <button
          sflBtn
          type="button"
          [class.wz-ready]="!w.confirmBlock()"
          [disabled]="!!w.confirmBlock() || w.store.saving()"
          [title]="w.confirmBlock() ?? w.confirmEffect()"
          (click)="w.confirm()"
        >
          Confirm
        </button>
      }
      @if (w.game().id) {
        <a
          sflBtn
          variant="ghost"
          routerLink="/admin/review"
        >
          Go to confirmation
        </a>
        <button
          sflBtn
          variant="ghost"
          type="button"
          class="wz-delete"
          [attr.aria-expanded]="w.confirmDelete()"
          aria-controls="wz-delete-confirm"
          (click)="w.confirmDelete.set(!w.confirmDelete())"
        >
          Delete game
        </button>
      }
    </div>
    @if (w.game().id && w.confirmDelete()) {
      <div
        id="wz-delete-confirm"
        class="k-callout wz-danger"
        role="alertdialog"
        aria-labelledby="wz-delete-h"
      >
        <p id="wz-delete-h">
          <b>Delete game {{ w.game().number }}?</b>
          It leaves the list and the ratings; it can be restored from the
          deleted games.
        </p>
        <div class="k-row">
          <button
            sflBtn
            variant="danger"
            type="button"
            [disabled]="w.deleting()"
            (click)="w.deleteGame()"
          >
            {{ w.deleting() ? 'Deleting…' : 'Yes, delete' }}
          </button>
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="w.confirmDelete.set(false)"
          >
            Keep it
          </button>
        </div>
      </div>
    }
  `,
})
export class WizardReviewStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly todos = inject(WizardTodos);
  protected readonly todosOn = inject(FeatureService).isOn('FF_ADMIN_TODO');
}
