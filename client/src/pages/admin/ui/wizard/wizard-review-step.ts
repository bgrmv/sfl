import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import { WizardTodos } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';
import { WizardReviewMediaComponent } from './wizard-review-media';
import { WizardStatsTableComponent } from './wizard-stats-table';

/**
 * Step 6 (board Review): the final score and table read only, the win chance, and Confirm. The
 * review lists what is still open in "To check" (S10.157); the goals, the MVPs and the captains duel are on the game
 * page (S10.146). Confirm is the vote: the creator's sends the game to review, another person's
 * publishes it (S10.35, S10.142); its hint says what publishing changes.
 */
@Component({
  selector: 'sfl-wizard-review-step',
  imports: [
    RouterLink,
    WizardReviewMediaComponent,
    WizardStatsTableComponent,
    ...KIT,
  ],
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
    .wz-done {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--sfl-pos);
    }
    .wz-left {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-left li {
      display: flex;
      gap: 10px;
      align-items: center;
      justify-content: space-between;
      padding: 8px 0;
      border-top: 1px solid var(--sfl-border);
      overflow-wrap: anywhere;
    }
    .wz-left li:first-child {
      border-top: 0;
    }
    .wz-left b {
      margin-right: 6px;
      color: var(--sfl-note);
      font-size: var(--sfl-fs-xs);
    }
    .wz-left small {
      display: block;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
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
          [aPerson]="w.captainOf(w.teams()[0].id)"
          [bPerson]="w.captainOf(w.teams()[1].id)"
          [a]="w.summary().score[0]"
          [b]="w.summary().score[1]"
          [aSub]="w.captainName(w.teams()[0].id)"
          [bSub]="w.captainName(w.teams()[1].id)"
          [people]="w.named()"
        />
      }
      @if (w.chance(); as c) {
        <div
          class="wz-chance"
          aria-label="Win chance estimate"
          role="group"
        >
          <p class="k-row k-between">
            <b class="k-num">
              <sfl-team-name
                [name]="w.teamName(w.teams()[0].id)"
                [person]="w.captainOf(w.teams()[0].id)"
              />
              &ngsp; {{ c.a }}%
            </b>
            <span class="k-muted">Win chance · estimate</span>
            <b class="k-num">
              <sfl-team-name
                [name]="w.teamName(w.teams()[1].id)"
                [person]="w.captainOf(w.teams()[1].id)"
              />
              &ngsp; {{ c.b }}%
            </b>
          </p>
          <sfl-split-bar
            [a]="c.a"
            [b]="c.b"
            [aLabel]="w.teamName(w.teams()[0].id)"
            [bLabel]="w.teamName(w.teams()[1].id)"
            [aPerson]="w.captainOf(w.teams()[0].id)"
            [bPerson]="w.captainOf(w.teams()[1].id)"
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
        @if (w.friendly()) {
          <span class="k-muted">
            The points are of this game only: the league does not count them
          </span>
        } @else {
          <span class="k-muted">Points · {{ w.system() }} system</span>
          <sfl-system-switch [season]="w.game().season" />
        }
      </div>
      <sfl-wizard-stats-table [readonly]="true" />
    </section>

    @if (w.changeable().size) {
      <section
        class="wz-box"
        data-changeable
        aria-labelledby="wz-open-h"
      >
        <h3 id="wz-open-h">Can still be changed</h3>
        <p class="k-hint">{{ w.additionsText() }}</p>
        <div class="k-row">
          @for (step of w.changeable(); track step) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              class="k-changeable"
              (click)="w.goTo(step)"
            >
              {{ labels[step] }}
            </button>
          }
        </div>
      </section>
    }

    <sfl-wizard-review-media />

    <section
      class="wz-box"
      data-left
      aria-labelledby="wz-left-h"
    >
      <h3 id="wz-left-h">To check</h3>
      @if (!w.toCheck().total) {
        <p class="wz-done">
          <sfl-icon
            name="check"
            [size]="16"
          />
          All done
        </p>
      } @else {
        <ul class="wz-left">
          @for (c of w.requiredLeft(); track c.id) {
            <li>
              <span>
                <b>Required</b>
                <sfl-people-text
                  [text]="c.text"
                  [people]="w.named()"
                />
                &ngsp;
                <small>
                  <sfl-people-text
                    [text]="c.hint"
                    [people]="w.named()"
                  />
                </small>
              </span>
              @if (c.step !== null) {
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  [attr.aria-label]="'Go to: ' + c.text"
                  (click)="w.openStep(c.step)"
                >
                  Fix
                </button>
              }
            </li>
          }
          @for (item of t.openItems(); track item.id) {
            <li>
              <span>
                <b>{{ item.kind === 'comment' ? 'Comment' : 'Question' }}</b>
                {{ item.text }}
                <small>
                  @if (t.closing(item) === 'own') {
                    yours: you close it
                  } @else {
                    closes:
                    <sfl-person-name
                      [of]="item.createdBy"
                      [text]="item.createdByName || 'someone'"
                    />
                  }
                  {{ t.answered(item) ? ' · answered' : '' }}
                </small>
              </span>
            </li>
          }
        </ul>
      }
    </section>

    <div class="k-row">
      @if (w.canVote() && w.game().status !== 'published') {
        <button
          sflBtn
          type="button"
          data-confirm
          [class.wz-ready]="!w.confirmBlock()"
          [disabled]="!!w.confirmBlock() || w.store.saving() || w.locked()"
          [title]="
            w.confirmBlock() ?? w.confirmEffect() + ': ' + w.publishEffect()
          "
          (click)="w.confirm()"
        >
          {{ w.confirmLabel() }}
        </button>
      }
      @if (w.game().id) {
        <a
          *sflPage="'/admin/games'"
          sflBtn
          variant="ghost"
          routerLink="/admin/review"
        >
          Go to confirmation
        </a>
      }
    </div>
  `,
})
export class WizardReviewStepComponent {
  protected readonly labels = {
    Game: 'Note and round review',
    Story: 'Tags, story and fans',
    Media: 'Photos and videos',
  } as const;
  protected readonly w = inject(WizardState);
  protected readonly t = inject(WizardTodos);
}
