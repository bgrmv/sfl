import {
  ChangeDetectionStrategy,
  Component,
  inject,
  computed,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { GameService, GameStageComponent } from '@entities/game';
import { PlayersService, PlayersStatsStore } from '@entities/player';
import { GameLease, NewGameStore } from '@features/game-edit';
import type { CanLeave } from '@shared/lib/can-leave';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardOrderEditor } from '../model/wizard-order-editor';
import { WizardTodos } from '../model/wizard-todos';
import { CONFIRMED_TEXT, WizardState } from '../model/wizard.state';
import { WizardCaptainsStepComponent } from './wizard/wizard-captains-step';
import { WizardDraftStepComponent } from './wizard/wizard-draft-step';
import { WizardGameStepComponent } from './wizard/wizard-game-step';
import { WizardOrderStepComponent } from './wizard/wizard-order-step';
import { WizardReviewStepComponent } from './wizard/wizard-review-step';
import { WizardStatsStepComponent } from './wizard/wizard-stats-step';
import { WizardMediaStepComponent } from './wizard/wizard-media-step';
import { WizardStoryStepComponent } from './wizard/wizard-story-step';
import { WizardActionsComponent } from './wizard/wizard-actions';
import { SeasonCloseBannerComponent } from './season-close-banner';
import { WizardSummaryBarComponent } from './wizard-summary-bar';

/**
 * The match wizard (S10.67): the frame of six steps; the state lives in `WizardState`,
 * each step is its own component.
 */
@Component({
  selector: 'sfl-admin-wizard-page',
  imports: [
    RouterLink,
    GameStageComponent,
    SeasonCloseBannerComponent,
    WizardSummaryBarComponent,
    WizardGameStepComponent,
    WizardCaptainsStepComponent,
    WizardDraftStepComponent,
    WizardStatsStepComponent,
    WizardStoryStepComponent,
    WizardMediaStepComponent,
    WizardOrderStepComponent,
    WizardReviewStepComponent,
    WizardActionsComponent,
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
    .wz-vote {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px var(--sfl-gap);
    }
    .wz-confirm {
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
    /* The toolbar of the step floats at the bottom: the end of the step stays above it */
    .k-page {
      padding-bottom: calc(76px + var(--sfl-gap));
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-mark,
      .wz-mark.error,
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
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'w.onBeforeUnload($event)' },
  template: `
    <div class="k-page k-page--admin">
      <nav
        class="wz-crumbs"
        aria-label="Breadcrumb"
      >
        <ol>
          <li><a routerLink="/admin">Dashboard</a></li>
          <li><a [routerLink]="'/admin/games' | sflPage">Games</a></li>
          <li aria-current="page">{{ w.crumb() }}</li>
        </ol>
        <!-- The vote, on every step (S10.142): the game is saved by itself, a vote is a decision -->
        <div class="wz-vote">
          <!-- The stage of the game, in the words of every view (S10.145) -->
          <sfl-game-stage
            data-publication
            [stage]="w.stage()"
            [detail]="w.stageDetail()"
            [mine]="w.stageMine()"
          />
          @if (w.canVote() && w.game().status !== 'published') {
            <button
              sflBtn
              class="wz-confirm"
              type="button"
              [disabled]="!!w.confirmBlock() || w.store.saving()"
              [title]="w.confirmBlock() ?? w.confirmEffect()"
              [attr.aria-describedby]="'wz-vote-why'"
              (click)="w.confirm()"
            >
              <sfl-icon
                name="check"
                [size]="18"
              />
              {{ w.confirmLabel() }}
            </button>
            <span
              id="wz-vote-why"
              class="k-small k-muted"
            >
              {{ w.confirmBlock() ?? w.confirmEffect() }}
            </span>
          }
        </div>
      </nav>
      <sfl-page-head
        [title]="w.title()"
        [lead]="w.friendly() ? leads.friendly : leads.league"
      />

      <!-- The last game of the season is saved: the season can be closed (S10.140) -->
      <sfl-season-close-banner [game]="w.game()" />

      @if (w.published() && !w.lease.closed() && w.changeable().size) {
        <p
          class="k-callout"
          role="status"
          data-published
        >
          <b>The game is published.</b>
          {{ w.additionsText() }} Look for the glowing frame.
          {{ confirmedText }}
        </p>
      } @else if (w.lease.state() === 'busy') {
        <p
          class="k-callout"
          role="alert"
        >
          {{ w.readOnlyReason() }}. You can look, but not change it{{
            todosOn() ? ': only "To check" stays open' : ''
          }}.
          <a
            *sflPage="'/admin/games'"
            routerLink="/admin/games"
          >
            Back to games
          </a>
        </p>
      } @else if (!w.canEdit) {
        <p
          class="k-callout"
          data-viewer
        >
          You check this game: the steps are read only. Ask, answer and close
          your own items in "To check", then confirm.
        </p>
      }

      <!-- The score and the steps stay on top while the step scrolls (owner 2026-12-21) -->
      <div
        class="wz-top"
        data-sticky
        sflHeightVar="--sfl-wizard-top"
      >
        <!-- The title scrolls away: which game this is stays in sight (owner 2026-12-21) -->
        @let g = w.game();
        <p
          class="wz-where"
          data-where
        >
          @if (w.friendly()) {
            Season {{ w.seasonOfGame() }} · {{ w.dayText() }} · Friendly game
          } @else {
            Season {{ w.seasonOfGame() }} · Sat {{ w.dayText() }} · Game
            {{ g.number || '—' }}
          }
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
            <li [hidden]="w.isHidden(i)">
              <button
                sflBtn
                size="sm"
                type="button"
                [variant]="i === w.step() ? 'primary' : 'ghost'"
                [attr.aria-current]="i === w.step() ? 'step' : null"
                [disabled]="!w.open()[i]"
                [class.k-changeable]="w.isChangeable(i)"
                [title]="w.open()[i] ? '' : 'Finish the steps before it first'"
                (click)="w.go(i)"
              >
                {{ w.numberOf(i) }} · {{ s }}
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
                @if (w.isChangeable(i)) {
                  <span class="k-visually-hidden">, can be changed</span>
                }
                @if (w.leftOnStep(i); as open) {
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
        <!-- While somebody else holds the lease the steps can be read, not changed; Game, Story, Media and
             Review lock what they have themselves: a published game keeps its additions open (S10.226) -->
        <fieldset
          class="wz-lock"
          [disabled]="w.locked() && w.step() > 0 && w.step() < 5"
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
            @case (5) {
              <sfl-wizard-story-step />
            }
            @case (w.steps.length - 1) {
              <sfl-wizard-review-step />
            }
            @default {
              <sfl-wizard-media-step />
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
      </sfl-card>
      <!-- The menus and the actions of the step: icons in the bottom right corner (S10.123, S10.124) -->
      <sfl-wizard-actions />
    </div>
  `,
})
export class AdminWizardPageComponent implements CanLeave {
  protected readonly w = inject(WizardState);
  protected readonly confirmedText = CONFIRMED_TEXT;
  protected readonly leads = {
    league:
      'Step by step: the game, the captains, the draft, the statistics, the goals, the story, the photos, the review. Every change is saved by itself. Confirm sends the game to review; the confirmation of another person publishes it.',
    friendly:
      'A friendly game: the captains, the squads, the goals, the assists and the MVP, without positions and the goal order. One person publishes it, and it changes no number of the league. A published one is corrected here, without a revoke.',
  };
  canLeave() {
    return this.w.canLeave();
  }
  private readonly features = inject(FeatureService);
  protected readonly todosOn = computed(() =>
    this.features.isOn('FF_ADMIN_TODO'),
  );
}
