import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameService } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { GameLease, NewGameStore } from '@features/game-edit';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardOrderEditor } from '../model/wizard-order-editor';
import { WizardTodos } from '../model/wizard-todos';
import { WizardState } from '../model/wizard.state';
import { WizardCaptainsStepComponent } from './wizard/wizard-captains-step';
import { WizardDraftStepComponent } from './wizard/wizard-draft-step';
import { WizardGameStepComponent } from './wizard/wizard-game-step';
import { WizardOrderStepComponent } from './wizard/wizard-order-step';
import { WizardReviewStepComponent } from './wizard/wizard-review-step';
import { WizardStatsStepComponent } from './wizard/wizard-stats-step';
import { WizardStoryComponent } from './wizard/wizard-story';
import { WizardTodosComponent } from './wizard/wizard-todos';
import { WizardDockComponent } from './wizard/wizard-dock';
import { WizardDock } from '../model/wizard-dock';
import { WizardSummaryBarComponent } from './wizard-summary-bar';

/**
 * The match wizard (S10.67): the frame of six steps; the state lives in `WizardState`,
 * each step is its own component.
 */
@Component({
  selector: 'sfl-admin-wizard-page',
  imports: [
    RouterLink,
    DatePipe,
    WizardSummaryBarComponent,
    WizardGameStepComponent,
    WizardCaptainsStepComponent,
    WizardDraftStepComponent,
    WizardStatsStepComponent,
    WizardOrderStepComponent,
    WizardReviewStepComponent,
    WizardStoryComponent,
    WizardTodosComponent,
    WizardDockComponent,
    ...KIT,
  ],
  styles: `
    /* ---- steps and their marks */
    .wz-top {
      position: sticky;
      top: env(safe-area-inset-top, 0px);
      z-index: 20;
      display: grid;
      gap: var(--sfl-gap);
      padding-block: var(--sfl-gap);
      background: var(--sfl-bg);
      border-bottom: 1px solid var(--sfl-border);
    }
    .wz-where {
      margin: 0;
      text-align: center;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-steps {
      margin: 0;
      list-style: none;
      padding: 0;
      justify-content: center;
    }
    .wz-mark {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      margin-left: 6px;
      border-radius: var(--sfl-radius-pill);
      font: 700 var(--sfl-fs-label) / 1 var(--sfl-font-body);
    }
    .wz-mark.ok {
      border: 1.5px solid currentColor;
    }
    .wz-mark.error {
      background: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    .wz-mark.todo {
      width: auto;
      min-width: 18px;
      padding: 0 4px;
      box-sizing: border-box;
      background: var(--sfl-note);
      color: var(--sfl-on-note);
    }
    /* ---- header: breadcrumbs */
    .wz-crumbs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px var(--sfl-gap);
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    .wz-crumbs ol {
      display: flex;
      flex-wrap: wrap;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-crumbs li + li::before {
      content: '/';
      padding: 0 8px;
      color: var(--sfl-chip);
    }
    .wz-crumbs a {
      color: inherit;
    }
    .wz-crumbs a:hover {
      color: var(--sfl-text);
    }
    .wz-crumbs [aria-current='page'] {
      color: var(--sfl-text);
      font-weight: 600;
    }
    .wz-lock {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .wz-save {
      min-height: 48px;
      padding: 0 var(--sfl-gap-lg);
      font-size: var(--sfl-fs-body);
      box-shadow: 0 0 0 4px
        color-mix(in srgb, var(--sfl-accent) 25%, transparent);
    }
    /* ---- states of the card, the marks and the buttons */
    .wz-card {
      display: block;
      border-radius: var(--sfl-radius);
      transition: box-shadow 0.25s;
    }
    .wz-card[data-state='ok'] {
      box-shadow: 0 0 0 1px
        color-mix(in srgb, var(--sfl-accent) 45%, transparent);
    }
    .wz-card[data-state='error'] {
      box-shadow: 0 0 0 2px var(--sfl-neg);
    }
    .wz-mark {
      animation: wz-pop 0.3s ease-out;
    }
    .wz-mark.error {
      animation:
        wz-pop 0.3s ease-out,
        wz-shake 0.4s 0.3s ease-in-out;
    }
    @keyframes wz-pop {
      from {
        transform: scale(0);
      }
      70% {
        transform: scale(1.25);
      }
      to {
        transform: scale(1);
      }
    }
    @keyframes wz-shake {
      25% {
        transform: translateX(-2px);
      }
      75% {
        transform: translateX(2px);
      }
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
      .wz-mark,
      .wz-mark.error,
      .wz-ready,
      .wz-card,
      .wz-picks li,
      .wz-verify li {
        animation: none;
        transition: none;
      }
    }
  `,
  providers: [
    NewGameStore,
    GameService,
    PlayersService,
    PlayersStatsStore,
    GameLease,
    WizardState,
    WizardOrderEditor,
    WizardTodos,
    WizardDock,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="k-page k-page--admin">
      <nav
        class="wz-crumbs"
        aria-label="Breadcrumb"
      >
        <ol>
          <li><a routerLink="/admin">Dashboard</a></li>
          <li><a routerLink="/admin/games">Games</a></li>
          <li aria-current="page">{{ w.crumb() }}</li>
        </ol>
        <button
          sflBtn
          class="wz-save"
          type="button"
          [disabled]="!w.canSave() || w.store.saving()"
          title="Saves the draft and goes to the list of games"
          (click)="w.saveAndClose($event)"
        >
          <sfl-icon
            name="check"
            [size]="18"
          />
          {{ w.store.saving() ? 'Saving…' : 'Save and close' }}
        </button>
      </nav>
      <sfl-page-head
        [title]="w.title()"
        lead="Six steps: game, captains, draft, statistics, goal order, review. The draft is saved on the server; publishing needs two confirmations."
      />

      @if (w.lease.state() === 'busy') {
        <p
          class="k-callout"
          role="alert"
        >
          {{ w.lease.owner() }} is editing this game
          @if (w.lease.until(); as until) {
            until {{ until | date: 'HH:mm' }}
          }
          . You can look, but not save.
        </p>
      }

      <!-- The score and the steps stay on top while the step scrolls (owner 2026-12-21) -->
      <div
        class="wz-top"
        data-sticky
      >
        <!-- The title scrolls away: which game this is stays in sight (owner 2026-12-21) -->
        @let g = w.game();
        <p
          class="wz-where"
          data-where
        >
          Season {{ g.season || '—' }} · Sat {{ w.dayText() }} · Game
          {{ g.number || '—' }}
        </p>
        <sfl-wizard-summary-bar
          [sides]="w.summary().sides"
          [score]="w.summary().score"
          [chance]="w.chance()"
        />
        <ol
          class="k-row wz-steps"
          aria-label="Steps"
        >
          @for (s of w.steps; track s; let i = $index) {
            <li>
              <button
                sflBtn
                size="sm"
                type="button"
                [variant]="i === w.step() ? 'primary' : 'ghost'"
                [attr.aria-current]="i === w.step() ? 'step' : null"
                [disabled]="!w.open()[i]"
                [title]="w.open()[i] ? '' : 'Finish the steps before it first'"
                (click)="w.go(i)"
              >
                {{ i + 1 }} · {{ s }}
                @switch (w.marks()[i]) {
                  @case ('ok') {
                    <span
                      class="wz-mark ok"
                      data-mark="ok"
                    >
                      <sfl-icon
                        name="check"
                        [size]="12"
                      />
                      <span class="k-visually-hidden">, done</span>
                    </span>
                  }
                  @case ('error') {
                    <span
                      class="wz-mark error"
                      data-mark="error"
                    >
                      <span aria-hidden="true">!</span>
                      <span class="k-visually-hidden">, has a problem</span>
                    </span>
                  }
                }
                @if (todosOn && todos.openOnStep(i); as open) {
                  <span
                    class="wz-mark todo"
                    data-mark="todo"
                  >
                    <span aria-hidden="true">{{ open }}</span>
                    <span class="k-visually-hidden">
                      , {{ open }} open to check
                    </span>
                  </span>
                }
              </button>
            </li>
          }
        </ol>
      </div>

      <sfl-card
        class="wz-card"
        [attr.data-state]="w.marks()[w.step()]"
        [title]="w.steps[w.step()]"
      >
        <!-- While somebody else holds the lease the steps can be read, not changed -->
        <fieldset
          class="wz-lock"
          [disabled]="w.locked()"
        >
          @switch (w.step()) {
            @case (0) {
              <sfl-wizard-game-step />
            }
            @case (1) {
              <sfl-wizard-captains-step />
            }
            @case (2) {
              <sfl-wizard-draft-step />
            }
            @case (3) {
              <sfl-wizard-stats-step />
            }
            @case (4) {
              <sfl-wizard-order-step />
            }
            @default {
              <sfl-wizard-review-step />
            }
          }
        </fieldset>
        @if (w.autosaveLabel()) {
          <p
            class="k-hint"
            role="status"
          >
            {{ w.autosaveLabel() }}
          </p>
        }
        <div class="k-row k-between">
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="w.step() === 0"
            (click)="w.step.set(w.step() - 1)"
          >
            ← Back
          </button>
          @if (w.step() < w.steps.length - 1) {
            <button
              sflBtn
              type="button"
              [variant]="w.marks()[w.step()] === 'error' ? 'danger' : 'primary'"
              [class.wz-ready]="w.marks()[w.step()] === 'ok'"
              [disabled]="!w.open()[w.next()]"
              (click)="w.go(w.next())"
            >
              @if (w.marks()[w.step()] === 'error') {
                <sfl-icon
                  name="warn"
                  [size]="16"
                />
              }
              Next: {{ w.steps[w.next()] }} →
            </button>
          }
        </div>
        @if (w.waitsFor(); as why) {
          <p
            class="k-hint wz-waits"
            data-waits
          >
            {{ why }}
          </p>
        }
      </sfl-card>
      <!-- Steps 2 to 5: the story floats over the page, outside the step, so it keeps its size -->
      @if (w.step() >= 1 && w.step() <= 4) {
        <sfl-wizard-story [floating]="true" />
      }
      <!-- The to-do list floats on every step (S10.99): questions for who checks the game -->
      @if (todosOn) {
        <sfl-wizard-todos />
      }
      <!-- The folded panels: icons in the bottom left corner, like the windows of a desktop -->
      <sfl-wizard-dock />
    </div>
  `,
})
export class AdminWizardPageComponent {
  protected readonly w = inject(WizardState);
  protected readonly todos = inject(WizardTodos);
  protected readonly todosOn = inject(FeatureService).isOn('FF_ADMIN_TODO');
}
