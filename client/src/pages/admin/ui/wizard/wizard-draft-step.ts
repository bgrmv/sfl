import {
  ChangeDetectionStrategy,
  Component,
  inject,
  type ElementRef,
  viewChild,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

@Component({
  selector: 'sfl-wizard-draft-step',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* ---- step 3: draft (board Draft) */
    .wz-swap {
      display: flex;
      flex-wrap: wrap;
      gap: 8px var(--sfl-gap);
      align-items: center;
      margin-top: var(--sfl-gap);
    }
    .wz-banner {
      display: flex;
      gap: 10px;
      align-items: center;
      margin: 0;
      padding: var(--sfl-gap);
      border-radius: var(--sfl-radius);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      font-size: var(--sfl-fs-sm);
    }
    .wz-draft {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      align-items: flex-start;
    }
    .wz-pool {
      flex: 2 1 360px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .wz-pool-head {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-gap);
      border-bottom: 1px solid var(--sfl-border);
    }
    .wz-pool h3,
    .wz-squad h3,
    .wz-verify h3,
    .wz-final h3 {
      margin: 0;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px var(--sfl-gap);
      align-items: center;
    }
    .wz-pool-list {
      list-style: none;
      margin: 0;
      padding: 0 var(--sfl-gap);
      max-height: 440px;
      overflow: auto;
      overscroll-behavior: contain;
    }
    .wz-player {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: var(--sfl-target);
      padding: 6px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .wz-player:first-child {
      border-top: 0;
    }
    .wz-player.first {
      box-shadow: inset 3px 0 0 var(--sfl-accent);
      padding-left: 8px;
    }
    .wz-no {
      flex: 0 0 28px;
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .wz-who {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .wz-sub {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 10px;
      font-size: var(--sfl-fs-label);
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
    }
    .wz-pos {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 700;
    }
    .wz-pos {
      flex: none;
      white-space: nowrap;
    }
    .wz-pos.none {
      color: var(--sfl-neg);
      font-weight: 400;
    }
    /* In a squad row the name gives way, the position stays on one line */
    .wz-picks .k-grow {
      min-width: 0;
      display: flex;
      flex-direction: column;
      overflow-wrap: anywhere;
    }
    .wz-picks .wz-pos.none {
      padding: 0 6px;
      border: 1px dashed currentColor;
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-label);
    }
    .wz-empty {
      padding: var(--sfl-gap) 0;
      color: var(--sfl-muted);
    }
    .wz-squad {
      flex: 1 1 240px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-gap);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-top: 4px solid var(--team);
      border-radius: var(--sfl-radius);
    }
    .wz-squad h3 {
      color: var(--team);
    }
    .wz-picks {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .wz-picks li {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      border-top: 1px solid var(--sfl-border);
      animation: wz-in 0.25s ease-out;
    }
    .wz-dual {
      margin-left: 6px;
      padding: 0 6px;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    /* The captain is a row of the squad, not a header: a tint, the team bar and a mark */
    .wz-picks li.cap {
      padding: 4px 8px 4px 10px;
      border-top-color: transparent;
      border-radius: var(--sfl-radius);
      box-shadow: inset 3px 0 0 var(--team);
      background: color-mix(in srgb, var(--team) 16%, transparent);
      font-weight: 700;
    }
    .wz-cap-label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--team);
    }
    @keyframes wz-in {
      from {
        opacity: 0;
        transform: translateY(-4px);
      }
    }
    .wz-order {
      flex: 0 0 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      font: 700 var(--sfl-fs-label) var(--sfl-font-head);
    }
    .wz-picks li.cap .wz-order {
      background: var(--team);
      color: var(--sfl-on-accent);
    }
    /* A pick button keeps the colour of its team, it does not jump to the team that picks next (owner 2026-12-19) */
    .wz-pick {
      border-color: var(--team);
      color: var(--team);
      transition:
        background-color 0.15s ease,
        color 0.15s ease,
        transform 0.15s ease,
        box-shadow 0.15s ease;
    }
    .wz-pick:hover,
    .wz-pick:focus-visible {
      background: var(--team);
      color: var(--sfl-on-accent);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px color-mix(in srgb, var(--team) 35%, transparent);
      filter: none;
    }
    .wz-pick:active {
      transform: translateY(0);
      box-shadow: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-pick,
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
  template: `
    @if (w.teams().length === 2) {
      <p
        class="wz-banner"
        role="status"
      >
        <sfl-icon
          name="assist"
          [size]="18"
        />
        <span>
          <b>
            Pick {{ w.rows().length + 1 }} ·
            {{ w.teamName(w.nextTeam()?.id ?? '') }} picks next.
          </b>
          Captains were chosen on the previous step. Enter in the search adds
          the first player found to {{ w.teamName(w.nextTeam()?.id ?? '') }}.
        </span>
      </p>
    }
    @if (w.store.swapEnabled()) {
      <div class="wz-swap">
        <button
          sflBtn
          type="button"
          [disabled]="w.locked()"
          (click)="w.swapSquads()"
        >
          <sfl-icon
            name="dual"
            [size]="16"
          />
          Swap squads
        </button>
        <span class="k-hint">
          The players change sides, the colours stay; the goals follow the
          players.
        </span>
      </div>
    }
    <div class="wz-draft">
      <section
        class="wz-pool"
        aria-labelledby="wz-pool-h"
      >
        <div class="wz-pool-head">
          <h3 id="wz-pool-h">
            Available players · {{ w.pool().length }}
            @if (w.pool().length !== w.free().length) {
              <span class="k-muted">of {{ w.free().length }}</span>
            }
          </h3>
          <div class="k-field">
            <label for="wz-search">Search</label>
            <input
              #search
              id="wz-search"
              class="k-input"
              type="search"
              autocomplete="off"
              placeholder="Nickname or number"
              [value]="w.query()"
              (input)="w.query.set($any($event.target).value)"
              (keydown.enter)="$event.preventDefault(); pickFirst()"
            />
          </div>
          <div class="wz-filters">
            <sfl-segmented
              label="Preferred position"
              [options]="w.positionFilters"
              [value]="w.posFilter()"
              (changed)="w.posFilter.set($event)"
            />
            <sfl-segmented
              label="Order"
              [options]="w.sorts"
              [value]="w.sortBy()"
              (changed)="w.sortBy.set($any($event))"
            />
            @if (w.rareCount() > 0) {
              <label class="k-check">
                <input
                  type="checkbox"
                  [checked]="w.showRare()"
                  (change)="w.showRare.set(!w.showRare())"
                />
                Show {{ w.rareCount() }} rare players (no game in six months)
              </label>
            }
            @if (w.filtersOn()) {
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="button"
                (click)="w.resetFilters()"
              >
                Reset filters
              </button>
            }
          </div>
        </div>
        <ul
          class="wz-pool-list"
          aria-label="Players to pick"
        >
          @for (p of w.pool(); track p.id; let first = $first) {
            <li
              class="wz-player"
              [class.first]="first && !!w.query()"
            >
              <span class="wz-no">{{ p.number ?? '' }}</span>
              <span class="wz-who">
                <b>{{ p.nickname }}</b>
                <span class="wz-sub">
                  <span
                    class="wz-pos"
                    [class.none]="!p.position"
                  >
                    <sfl-position-badge
                      [role]="p.position"
                      [detail]="p.positionDetail"
                      [size]="14"
                      empty="no position"
                    />
                  </span>
                  @if (p.games) {
                    <span>{{ p.games }} games · {{ p.points }} pts</span>
                    <span [attr.title]="'Goals / assists / ± / last result'">
                      {{ w.statLine(p.stats) }}
                    </span>
                  } @else {
                    <span>no games this season</span>
                  }
                </span>
              </span>
              @for (team of w.teams(); track team.id) {
                <button
                  sflBtn
                  class="wz-pick"
                  size="sm"
                  variant="ghost"
                  type="button"
                  [style.--team]="w.teamColor(team.id)"
                  [attr.aria-label]="
                    'Add ' + p.nickname + ' to ' + w.teamName(team.id)
                  "
                  (click)="pickTo(p.id, team.id)"
                >
                  + {{ w.teamName(team.id) }}
                </button>
              }
            </li>
          } @empty {
            <li class="wz-empty">
              Nobody matches.
              @if (w.filtersOn()) {
                <button
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  (click)="w.resetFilters()"
                >
                  Reset filters
                </button>
              }
            </li>
          }
        </ul>
      </section>
      @for (team of w.teams(); track team.id) {
        <section
          class="wz-squad"
          [style.--team]="w.teamColor(team.id)"
          [attr.aria-labelledby]="'wz-squad-' + team.id"
        >
          <h3 [id]="'wz-squad-' + team.id">
            {{ w.teamName(team.id) }} · {{ w.rowsOf(team.id).length }}
          </h3>
          <ol class="wz-picks">
            @for (r of w.orderedRowsOf(team.id); track r.id; let i = $index) {
              <li [class.cap]="r.isCaptain">
                <span class="wz-order">
                  @if (r.isCaptain) {
                    <sfl-icon
                      name="captain"
                      [size]="14"
                    />
                  } @else {
                    {{ i }}
                  }
                </span>
                <span class="k-grow">
                  @if (r.isCaptain) {
                    <span class="wz-cap-label">Captain</span>
                  }
                  <span>
                    {{ r.playerData.nickname }}
                    @if (r.isDual) {
                      <span class="wz-dual">dual</span>
                    }
                  </span>
                </span>
                <span
                  class="wz-pos"
                  [class.none]="!r.position"
                  [attr.title]="r.position ? null : 'No position'"
                >
                  <sfl-position-badge
                    [role]="r.position"
                    [detail]="r.positionDetail"
                    [size]="14"
                    empty="no pos."
                  />
                </span>
                @if (!r.isCaptain && !r.isDual) {
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    [attr.aria-label]="
                      'Add ' +
                      r.playerData.nickname +
                      ' to ' +
                      w.otherTeamName(team.id) +
                      ' too'
                    "
                    [title]="
                      'Also plays for ' + w.otherTeamName(team.id) + ' (dual)'
                    "
                    (click)="w.setDual(r)"
                  >
                    <sfl-icon
                      name="dual"
                      [size]="14"
                    />
                  </button>
                }
                @if (!r.isCaptain) {
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    [attr.aria-label]="
                      'Remove ' +
                      r.playerData.nickname +
                      ' from ' +
                      w.teamName(team.id)
                    "
                    (click)="w.removeFromTeam(r)"
                  >
                    ×
                  </button>
                }
              </li>
            } @empty {
              <li class="wz-empty">No players yet</li>
            }
          </ol>
        </section>
      }
    </div>
  `,
})
export class WizardDraftStepComponent {
  protected readonly w = inject(WizardState);

  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  /** A pick puts the cursor back into the search. */
  protected pickTo(playerId: string, teamId: string) {
    this.w.pickTo(playerId, teamId);
    this.search()?.nativeElement.focus();
  }
  protected pickFirst() {
    const first = this.w.pool()[0];
    const team = this.w.nextTeam();
    if (first && team) this.pickTo(first.id, team.id);
  }
}
