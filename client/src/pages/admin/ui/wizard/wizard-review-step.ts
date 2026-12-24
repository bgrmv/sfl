import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardStatsTableComponent } from './wizard-stats-table';

/**
 * Step 6 (board Review): the final score and table read only, the win chance, and Confirm. The
 * checks are the icon of the toolbar; the goals, the MVPs and the captains duel are on the game
 * page (S10.146). Confirm is the vote: the creator's sends the game to review, another person's
 * publishes it (S10.35, S10.142); its hint says what publishing changes.
 */
@Component({
  selector: 'sfl-wizard-review-step',
  imports: [RouterLink, WizardStatsTableComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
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
    .wz-box {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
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
            Win chance before the game, an estimate, not a bet: the points per
            game of each player in his career in the chosen scoring system,
            pulled to the league average while he has few games, times his share
            of this game (a transfer half for each team); the difference of the
            teams on one curve, 50% for equal squads.
          </p>
        </div>
      }
      <div class="k-row k-between wz-system">
        <span class="k-muted">Points · {{ w.system() }} system</span>
        <sfl-system-switch [season]="w.game().season" />
      </div>
      <sfl-wizard-stats-table [readonly]="true" />
    </section>

    <div class="k-row">
      @if (w.canVote() && w.game().status !== 'published') {
        <button
          sflBtn
          type="button"
          data-confirm
          [class.wz-ready]="!w.confirmBlock()"
          [disabled]="!!w.confirmBlock() || w.store.saving()"
          [title]="
            w.confirmBlock() ?? w.confirmEffect() + ': ' + w.publishEffect()
          "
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
}
