import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PLAYER_FILTERS } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardInviteComponent } from './wizard-invite';

@Component({
  selector: 'sfl-wizard-captains-step',
  imports: [WizardInviteComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* ---- step 2: captains (boards: Captains, CaptainsDuel) */
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    .wz-caps-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: var(--sfl-gap-lg) var(--sfl-gap);
    }
    .wz-caps-head > p {
      flex: 1 1 100%;
      margin: 0;
    }
    .wz-team-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .wz-draft-mark {
      flex: none;
      padding: 2px 10px;
      border: 1px solid var(--team);
      border-radius: var(--sfl-radius-pill);
      color: var(--team);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .wz-draft-mark.first {
      background: var(--team);
      color: var(--sfl-on-accent);
    }
    .wz-caps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
    }
    .wz-team {
      flex: 1 1 320px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-top: 6px solid var(--team);
      border-radius: var(--sfl-radius);
    }
    .wz-team h3 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font: 600 var(--sfl-fs-h2-compact) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-shield {
      color: var(--team);
    }
    .wz-captain {
      display: flex;
      align-items: center;
      gap: var(--sfl-gap);
      min-height: 96px;
      box-sizing: border-box;
      padding: var(--sfl-pad-card);
      border-radius: var(--sfl-radius);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    /* Under the select: one thin line, the card takes its place once a captain is chosen */
    .wz-captain.empty {
      min-height: 0;
      padding: 6px var(--sfl-pad-card);
      background: transparent;
      color: var(--sfl-muted);
      border: 1px dashed var(--sfl-chip);
      justify-content: center;
      font-size: var(--sfl-fs-xs);
    }
    .wz-kicker {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .wz-cap-name {
      font: 600 var(--sfl-fs-h2) / 1.15 var(--sfl-font-head);
      letter-spacing: 0.03em;
    }
    .wz-cap-meta {
      font-size: var(--sfl-fs-label);
    }
    .wz-wdl {
      display: flex;
      gap: 6px;
      margin-top: 4px;
    }
    .wz-pairs {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .wz-pairs h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-absent {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .wz-absent legend {
      margin-bottom: 6px;
    }
    .wz-absent [aria-pressed='true'] {
      text-decoration: line-through;
      color: var(--sfl-muted);
    }
    .wz-pair-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .wz-pair {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 8px;
      width: 100%;
      padding: 8px var(--sfl-pad-card);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .wz-pair:hover,
    .wz-pair:focus-visible {
      border-color: var(--sfl-accent);
    }
    .wz-pair.planned {
      border-color: var(--sfl-accent);
    }
    .wz-pair-why {
      flex: 1 1 100%;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .wz-wdl span {
      padding: 1px 8px;
      border: 1px solid currentColor;
      border-radius: var(--sfl-radius-pill);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <div class="wz-caps-head">
      <p class="k-muted">
        One captain per team. The captain leads the team and picks in the draft;
        the left team picks first. The swaps are in the toolbar at the bottom.
        The captains duel is on the page of the game.
      </p>
      <sfl-segmented
        label="Statistics of the captains"
        [options]="w.periods"
        [value]="w.period()"
        (changed)="w.period.set($any($event))"
      />
      <sfl-system-switch
        [season]="w.period() === 'Season' ? w.game().season : 'all'"
      />
    </div>
    @if (w.tournamentOn() && w.poolCaptains().length) {
      <section
        class="wz-pairs"
        aria-labelledby="wz-pairs-title"
      >
        <h3 id="wz-pairs-title">Suggested pairs · captains tournament</h3>
        <fieldset class="wz-absent">
          <legend class="k-small k-muted">
            Did not come: left out of the suggestions
          </legend>
          @for (c of w.poolCaptains(); track c.id) {
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-pressed]="c.absent"
              [attr.data-absent]="c.id"
              (click)="w.toggleAbsent(c.id)"
            >
              <sfl-person-name
                [of]="c.id"
                [text]="c.name"
              />
            </button>
          }
        </fieldset>
        @if (w.pairSuggestions().length) {
          <ol class="wz-pair-list">
            @for (p of w.pairSuggestions(); track p.first + p.second) {
              <li>
                <button
                  type="button"
                  class="wz-pair"
                  [class.planned]="p.planned"
                  [disabled]="w.locked()"
                  [attr.data-pair]="p.first + ':' + p.second"
                  (click)="w.pickPair(p.first, p.second)"
                >
                  <b>
                    <sfl-person-name
                      [of]="p.first"
                      [text]="p.firstName"
                    />
                  </b>
                  &ngsp;
                  <span class="k-small">first draft</span>
                  vs
                  <b>
                    <sfl-person-name
                      [of]="p.second"
                      [text]="p.secondName"
                    />
                  </b>
                  &ngsp;
                  <span class="k-small">second draft</span>
                  <span class="wz-pair-why">{{ p.reason }}</span>
                </button>
              </li>
            }
          </ol>
        } @else {
          <p class="k-muted">
            No pair to suggest: fewer than two captains came, or the tournament
            is over. Choose the captains below.
          </p>
        }
      </section>
    }
    <div class="wz-caps">
      @for (c of w.captainViews(); track c.team.id) {
        <section
          class="wz-team"
          [attr.aria-labelledby]="'wz-team-' + c.team.id"
          [style.--team]="w.teamColor(c.team.id)"
        >
          <div class="wz-team-head">
            <h3 [id]="'wz-team-' + c.team.id">
              <sfl-icon
                class="wz-shield"
                name="crest"
                [size]="26"
              />
              {{ c.colour }}
            </h3>
            <span
              class="wz-draft-mark"
              [class.first]="c.first"
              [attr.data-draft]="c.first ? 'first' : 'second'"
            >
              {{ c.first ? 'First draft' : 'Second draft' }}
            </span>
          </div>
          <div class="k-field">
            <sfl-select
              [label]="'Captain · ' + c.colour"
              placeholder="Choose a captain"
              [options]="w.captainOptions(c.team.id)"
              [filters]="filters"
              [value]="w.captainOf(c.team.id) ?? null"
              (valueChange)="w.setCaptain(c.team.id, $event ?? '')"
            />
          </div>
          @if (c.captain; as cap) {
            <div
              class="wz-captain"
              [attr.data-captain]="c.team.id"
            >
              <sfl-avatar
                [text]="cap.ini"
                [src]="cap.picture"
                [size]="64"
              />
              <div>
                <div class="wz-kicker">
                  <sfl-icon
                    name="captain"
                    [size]="14"
                  />
                  Captain · {{ w.period() }}
                </div>
                @let who = w.person({ playerId: w.captainOf(c.team.id)! });
                <div class="wz-cap-name">
                  <sfl-person-name
                    [name]="who.name"
                    [nickname]="who.nickname"
                    [surname]="who.surname"
                    [text]="cap.name"
                  />
                </div>
                @if (cap.rec; as r) {
                  <div class="wz-cap-meta">
                    {{ r.games }} games as captain · {{ r.rate }}% won
                  </div>
                  <div
                    class="wz-wdl"
                    [attr.aria-label]="
                      r.w + ' wins, ' + r.d + ' draws, ' + r.l + ' losses'
                    "
                  >
                    <span>{{ r.w }} W</span>
                    ·
                    <span>{{ r.d }} D</span>
                    ·
                    <span>{{ r.l }} L</span>
                  </div>
                } @else {
                  <div class="wz-cap-meta">No games as captain yet</div>
                }
              </div>
            </div>
          } @else {
            <div class="wz-captain empty">No captain yet</div>
          }
        </section>
      }
    </div>
    @if (w.friendly()) {
      <sfl-wizard-invite />
    }
  `,
})
export class WizardCaptainsStepComponent {
  protected readonly filters = PLAYER_FILTERS;
  protected readonly w = inject(WizardState);
}
