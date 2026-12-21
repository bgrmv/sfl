import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

@Component({
  selector: 'sfl-wizard-captains-step',
  imports: [...KIT],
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
    .wz-caps-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap-lg);
    }
    .wz-caps-actions button {
      padding-inline: 20px;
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
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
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
    .wz-wdl span {
      padding: 1px 8px;
      border: 1px solid currentColor;
      border-radius: var(--sfl-radius-pill);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
    }
    .wz-duel {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      background: var(--sfl-score-bg);
      border-radius: var(--sfl-radius);
    }
    .wz-duel h3 {
      margin: 0;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-vs {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: var(--sfl-gap);
      font: 700 var(--sfl-fs-h2) / 1.1 var(--sfl-font-head);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .wz-vs .b {
      text-align: right;
    }
    .wz-vs .vs {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wz-duel table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
    }
    .wz-duel tr {
      border-top: 1px solid var(--sfl-border);
    }
    .wz-duel td {
      padding: 8px;
      font: 400 var(--sfl-fs-h2-compact) var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .wz-duel td:first-child {
      text-align: right;
    }
    .wz-duel td.lead {
      font-weight: 700;
      color: var(--sfl-accent);
    }
    .wz-duel td.lead::after {
      content: '';
      display: block;
      width: 40px;
      height: 2px;
      margin-top: 2px;
      background: var(--sfl-accent);
    }
    .wz-duel td:first-child.lead::after {
      margin-left: auto;
    }
    .wz-duel th {
      width: 34%;
      padding: 8px 6px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-met {
      display: flex;
      height: 28px;
      gap: 2px;
      border-radius: var(--sfl-radius);
      overflow: hidden;
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
    }
    .wz-met span {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      white-space: nowrap;
    }
    .wz-met .a {
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .wz-met .d {
      background: var(--sfl-chip);
    }
    .wz-met .b {
      box-shadow: inset 0 0 0 1px var(--sfl-muted);
    }
  `,
  template: `
    <div class="wz-caps-head">
      <p class="k-muted">
        One captain per team. The captain leads the team and picks in the draft;
        the left team picks first. Swap captains moves the people, the colours
        stay; Swap colours changes the colours, the people stay.
      </p>
      <div
        class="wz-caps-actions"
        role="group"
        aria-label="Swap the sides"
      >
        <button
          sflBtn
          type="button"
          [disabled]="w.locked() || !w.store.swapEnabled()"
          (click)="w.swapSquads()"
        >
          <sfl-icon
            name="players"
            [size]="18"
          />
          Swap captains
        </button>
        <button
          sflBtn
          type="button"
          [disabled]="w.locked()"
          (click)="w.swapColours()"
        >
          <sfl-icon
            name="theme"
            [size]="18"
          />
          Swap colours
        </button>
      </div>
      <sfl-segmented
        label="Statistics of the captains"
        [options]="w.periods"
        [value]="w.period()"
        (changed)="w.period.set($any($event))"
      />
    </div>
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
                <div class="wz-cap-name">{{ cap.name }}</div>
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
    @if (w.duel(); as d) {
      <section
        id="wz-duel"
        class="wz-duel"
        aria-labelledby="wz-duel-h"
      >
        <h3 id="wz-duel-h">Captains duel · {{ w.period() }}</h3>
        <div
          class="wz-vs"
          aria-hidden="true"
        >
          <span>{{ d.a }}</span>
          <span class="vs">VS</span>
          <span class="b">{{ d.b }}</span>
        </div>
        <table>
          <caption class="k-visually-hidden">
            {{ d.a }} and {{ d.b }} compared
          </caption>
          <thead class="k-visually-hidden">
            <tr>
              <th scope="col">{{ d.a }}</th>
              <th scope="col">Measure</th>
              <th scope="col">{{ d.b }}</th>
            </tr>
          </thead>
          <tbody>
            @for (r of d.rows; track r.label) {
              <tr>
                <td [class.lead]="r.lead === 'a'">{{ r.a }}</td>
                <th scope="row">{{ r.label }}</th>
                <td [class.lead]="r.lead === 'b'">{{ r.b }}</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="k-hint">
          The better value is bold and yellow with a line under it.
        </p>
        @if (d.met.games) {
          <h3>When they met · {{ d.met.games }} games</h3>
          <div
            class="wz-met"
            role="img"
            [attr.aria-label]="
              d.a +
              ' ' +
              d.met.aWins +
              ' wins, ' +
              d.met.draws +
              ' draws, ' +
              d.b +
              ' ' +
              d.met.bWins +
              ' wins'
            "
          >
            @if (d.met.aWins) {
              <span
                class="a"
                [style.flex]="d.met.aWins"
              >
                {{ d.a }} {{ d.met.aWins }}
              </span>
            }
            @if (d.met.draws) {
              <span
                class="d"
                [style.flex]="d.met.draws"
              >
                {{ d.met.draws }}
              </span>
            }
            @if (d.met.bWins) {
              <span
                class="b"
                [style.flex]="d.met.bWins"
              >
                {{ d.b }} {{ d.met.bWins }}
              </span>
            }
          </div>
        } @else {
          <h3>First meeting of the two</h3>
        }
      </section>
    }
  `,
})
export class WizardCaptainsStepComponent {
  protected readonly w = inject(WizardState);
}
