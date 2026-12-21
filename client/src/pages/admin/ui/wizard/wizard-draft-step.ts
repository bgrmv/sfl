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
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    /* Swapping is about the squads, so it stands under them, apart from the pick banner (owner 2026-12-20) */
    .wz-swap {
      display: flex;
      flex-wrap: wrap;
      gap: 8px var(--sfl-gap);
      align-items: center;
      justify-content: flex-end;
      padding-top: var(--sfl-gap);
      border-top: 1px solid var(--sfl-border);
    }
    .wz-swap .k-hint {
      max-width: 52ch;
      text-align: right;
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
    /* The search with its two tools: the filter opens a panel, the order switches at a press (owner 2026-12-20) */
    .wz-searchbar {
      display: flex;
      gap: 6px;
    }
    .wz-searchbar .k-input {
      flex: 1 1 auto;
      min-width: 0;
    }
    .wz-tool {
      position: relative;
      flex: none;
      display: inline-grid;
      place-content: center;
      width: var(--sfl-target);
      height: var(--sfl-target);
      padding: 0;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
      cursor: pointer;
      transition:
        border-color 0.15s ease,
        color 0.15s ease;
    }
    .wz-tool:hover,
    .wz-tool.open {
      border-color: var(--sfl-muted);
      color: var(--sfl-text);
    }
    .wz-tool:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    /* Not the default: the tool is in the accent, the filter carries a dot */
    .wz-tool.on {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
    }
    .wz-tool.on[aria-controls]::after {
      content: '';
      position: absolute;
      top: 6px;
      right: 6px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--sfl-accent);
      box-shadow: 0 0 0 2px var(--sfl-surface-2);
    }
    .wz-filters {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .wz-tools {
      display: flex;
      flex-wrap: wrap;
      gap: 8px var(--sfl-gap);
      align-items: center;
    }
    .wz-reset {
      margin-left: auto;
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
    /* The position in front of the name, one width for the column: the tile is the code */
    .wz-tile {
      flex: 0 0 3.2em;
      display: inline-flex;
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
    /* A pick button keeps the colour of its team, it does not jump to the team that picks next (owner 2026-12-19).
       Only a plus in the colour of the team: the name is in the tooltip and the label (owner 2026-12-20) */
    .wz-pick {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--sfl-target);
      height: var(--sfl-target);
      padding: 0;
      border: 2px solid var(--team);
      border-radius: var(--sfl-radius);
      background: color-mix(in srgb, var(--team) 12%, transparent);
      color: var(--team);
      cursor: pointer;
      transition:
        background-color 0.15s ease,
        color 0.15s ease,
        transform 0.15s ease,
        box-shadow 0.15s ease;
    }
    .wz-pick:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .wz-pick:hover,
    .wz-pick:focus-visible {
      background: var(--team);
      color: var(--sfl-on-accent);
      transform: translateY(-1px);
      box-shadow: 0 4px 12px color-mix(in srgb, var(--team) 35%, transparent);
    }
    .wz-pick:active {
      transform: translateY(0);
      box-shadow: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-pick,
      .wz-tool,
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
            <div class="wz-searchbar">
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
              <button
                class="wz-tool"
                type="button"
                aria-label="Filters"
                aria-controls="wz-filters"
                [attr.aria-expanded]="w.filtersOpen()"
                [class.open]="w.filtersOpen()"
                [class.on]="w.panelFilterOn()"
                [attr.title]="
                  w.panelFilterOn() ? 'Filters: ' + w.pos() : 'Filters'
                "
                (click)="w.filtersOpen.set(!w.filtersOpen())"
              >
                <sfl-icon
                  name="filter"
                  [size]="20"
                />
              </button>
              <button
                class="wz-tool"
                type="button"
                [class.on]="w.sortBy() === 'Points'"
                [attr.aria-label]="
                  w.sortBy() === 'Name' ? 'Sort by points' : 'Sort by name'
                "
                [attr.title]="
                  w.sortBy() === 'Name'
                    ? 'By name. Press to sort by points'
                    : 'By points. Press to sort by name'
                "
                (click)="w.toggleSort()"
              >
                <sfl-icon
                  [name]="w.sortBy() === 'Name' ? 'sort-name' : 'sort-points'"
                  [size]="20"
                />
              </button>
            </div>
          </div>
          @if (w.filtersOpen()) {
            <div
              id="wz-filters"
              class="wz-filters"
            >
              <sfl-position-filter
                [value]="w.pos()"
                [counts]="w.posCounts()"
                (changed)="w.pos.set($event)"
              />
              <div class="wz-tools">
                @if (w.rareCount() > 0) {
                  <label class="k-check">
                    <input
                      type="checkbox"
                      [checked]="w.showRare()"
                      (change)="w.showRare.set(!w.showRare())"
                    />
                    Show {{ w.rareCount() }} rare players (no game in six
                    months)
                  </label>
                }
                <button
                  class="wz-reset"
                  sflBtn
                  size="sm"
                  variant="ghost"
                  type="button"
                  [disabled]="!w.filtersOn()"
                  (click)="w.resetFilters()"
                >
                  <sfl-icon
                    name="close"
                    [size]="14"
                  />
                  Reset filters
                </button>
              </div>
            </div>
          }
        </div>
        <p
          class="k-small k-muted wz-pool-legend"
          data-pool-legend
        >
          Points
          <sfl-metric-hint metric="points" />
          · goals
          <sfl-metric-hint metric="goals" />
          / assists
          <sfl-metric-hint metric="assists" />
          / ±
          <sfl-metric-hint metric="plusMinus" />
          / balance
          <sfl-metric-hint metric="balance" />
          of the season, in the chosen system
        </p>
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
              <span class="wz-tile">
                <sfl-position-badge
                  [role]="p.position"
                  [detail]="p.positionDetail"
                  empty=""
                />
              </span>
              <span class="wz-who">
                <b>{{ p.nickname }}</b>
                <span class="wz-sub">
                  @if (p.games) {
                    <span>{{ p.games }} games · {{ p.points }} pts</span>
                    <span [attr.title]="'Goals / assists / ± / balance'">
                      {{ w.statLine(p.stats) }}
                    </span>
                  } @else {
                    <span>no games this season</span>
                    @if (p.careerPoints) {
                      <span>{{ p.careerPoints }} pts in career</span>
                    }
                  }
                </span>
              </span>
              @for (team of w.teams(); track team.id) {
                <button
                  class="wz-pick"
                  type="button"
                  [style.--team]="w.teamColor(team.id)"
                  [attr.aria-label]="
                    'Add ' + p.nickname + ' to ' + w.teamName(team.id)
                  "
                  [attr.title]="'Add to ' + w.teamName(team.id)"
                  (click)="pickTo(p.id, team.id)"
                >
                  <sfl-icon
                    name="plus"
                    [size]="22"
                    weight="bold"
                  />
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
                      <span class="wz-dual">transfer</span>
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
                    [dense]="true"
                    team="var(--team)"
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
                      'Moves to ' +
                      w.otherTeamName(team.id) +
                      ' at half-time (transfer)'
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
    @if (w.store.swapEnabled()) {
      <div class="wz-swap">
        <span class="k-hint">
          The players change sides, the colours stay; the goals follow the
          players.
        </span>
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
      </div>
    }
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
