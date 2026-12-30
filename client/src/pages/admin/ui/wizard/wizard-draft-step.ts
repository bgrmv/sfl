import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import {
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  type CdkDragDrop,
} from '@angular/cdk/drag-drop';
import { MatDialog } from '@angular/material/dialog';
import { adminNameOf, PLAYER_FILTERS } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import {
  QuickAddPlayerDialogComponent,
  type QuickAddData,
} from '../quick-add-player-dialog';
import { WizardInviteComponent } from './wizard-invite';
import { WizardTodoFlagComponent } from './wizard-todo-flag';

@Component({
  selector: 'sfl-wizard-draft-step',
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    WizardInviteComponent,
    WizardTodoFlagComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* ---- step 3: draft (board Draft) */
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    .wz-banner {
      display: flex;
      gap: 10px;
      align-items: center;
      margin: 0;
      padding: var(--sfl-gap);
      border-radius: var(--sfl-radius);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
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
    .wz-sub sfl-stat-chips {
      flex: 1 1 100%;
    }
    /* A phone: the numbers get a line of their own under the name and the buttons, not a column */
    @media (max-width: 640px) {
      .wz-player {
        flex-wrap: wrap;
        row-gap: 4px;
      }
      .wz-who {
        display: contents;
      }
      .wz-who > b {
        flex: 1 1 0;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .wz-sub {
        order: 1;
        flex: 1 0 100%;
      }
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
    .wz-add {
      padding: 8px var(--sfl-gap);
      border-top: 1px solid var(--sfl-border);
    }
    .wz-add button {
      max-width: 100%;
      overflow-wrap: anywhere;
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
    /* The number of a pick is the handle of the drag (S10.139) */
    button.wz-order {
      padding: 0;
      border: 0;
      color: inherit;
      cursor: grab;
      touch-action: none;
    }
    button.wz-order:hover {
      background: color-mix(in srgb, var(--team) 40%, var(--sfl-chip));
    }
    button.wz-order:focus-visible {
      outline: 2px solid var(--team);
      outline-offset: 2px;
    }
    .cdk-drag-preview.wz-pick-row {
      box-sizing: border-box;
      padding: 0 8px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
      box-shadow: 0 8px 24px rgb(0 0 0 / 45%);
      cursor: grabbing;
    }
    .cdk-drag-placeholder {
      opacity: 0.35;
    }
    .cdk-drop-list-dragging li:not(.cdk-drag-placeholder) {
      transition: transform 0.2s ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .cdk-drop-list-dragging li:not(.cdk-drag-placeholder) {
        transition: none;
      }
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
    /* The actions of a squad row (S10.127): one square of the kit, the meaning shows on hover */
    .wz-act {
      flex: none;
      display: inline-grid;
      place-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
      cursor: pointer;
      transition:
        border-color 0.15s ease,
        color 0.15s ease,
        background-color 0.15s ease;
    }
    .wz-act:hover,
    .wz-act:focus-visible {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
    }
    .wz-act.remove:hover,
    .wz-act.remove:focus-visible {
      border-color: var(--sfl-neg);
      color: var(--sfl-neg);
      background: color-mix(in srgb, var(--sfl-neg) 10%, transparent);
    }
    .wz-act:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-pick,
      .wz-act,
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
            <sfl-team-name
              [name]="w.teamName(w.nextTeam()?.id ?? '')"
              [person]="w.captainOf(w.nextTeam()?.id ?? '')"
            />
            &ngsp; picks next.
          </b>
          Captains were chosen on the previous step. Enter in the search adds
          the first player found to
          <sfl-team-name
            [name]="w.teamName(w.nextTeam()?.id ?? '')"
            [person]="w.captainOf(w.nextTeam()?.id ?? '')"
          />
          .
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
                  w.panelFilterOn()
                    ? 'Filters: ' + w.panelFilters().join(', ')
                    : 'Filters'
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
              role="group"
              aria-label="Filters"
            >
              <sfl-filter-chips
                label="Players"
                [filters]="filters"
                [(state)]="w.playerFilters"
              />
              @if (w.hasPositions()) {
                <sfl-position-select
                  label="Preferred position"
                  placeholder="All positions"
                  [multiple]="true"
                  [fill]="true"
                  [counts]="w.posCounts()"
                  [bottomInset]="overToolbar"
                  [(values)]="w.pos"
                />
              }
              <div class="wz-tools">
                @if (w.rareCount() > 0) {
                  <label class="k-check">
                    <input
                      type="checkbox"
                      [checked]="w.showRare()"
                      (change)="w.toggleRare()"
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
              <!-- Positions exist from S26/27 only (S10.127) -->
              @if (w.hasPositions()) {
                <span class="wz-tile">
                  <sfl-position-badge
                    [role]="p.position"
                    [detail]="p.positionDetail"
                    empty=""
                  />
                </span>
              }
              <span class="wz-who">
                <b>
                  <sfl-person-name
                    [of]="p.id"
                    [text]="p.name"
                  />
                  &ngsp;
                  @if (w.isInvited(p.id)) {
                    <sfl-badge tone="outline">Invited</sfl-badge>
                  }
                  @if (p.isNew && w.showsNew()) {
                    <sfl-badge
                      tone="outline"
                      title="The first five games in the league"
                    >
                      New
                    </sfl-badge>
                  }
                </b>
                <span class="wz-sub">
                  @if (w.isInvited(p.id)) {
                    <span>not in the league, no statistics</span>
                  } @else if (p.games) {
                    <sfl-stat-chips [stats]="w.statChips(p)" />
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
                    'Add ' + p.name + ' to ' + w.teamName(team.id)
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
        @if (w.friendly()) {
          <div class="wz-add">
            <sfl-wizard-invite />
          </div>
        }
        @if (w.canAddPlayer()) {
          <div class="wz-add">
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              data-add-player
              (click)="addPlayer()"
            >
              <sfl-icon
                name="plus"
                [size]="16"
              />
              {{
                w.nicknameToAdd()
                  ? 'Add “' + w.nicknameToAdd() + '” to the league'
                  : 'Add a new player to the league'
              }}
            </button>
          </div>
        }
      </section>
      @for (team of w.teams(); track team.id) {
        <section
          class="wz-squad"
          [style.--team]="w.teamColor(team.id)"
          [attr.aria-labelledby]="'wz-squad-' + team.id"
        >
          <h3 [id]="'wz-squad-' + team.id">
            <sfl-team-name
              [name]="w.teamName(team.id)"
              [person]="w.captainOf(team.id)"
            />
            · {{ w.rowsOf(team.id).length }}
          </h3>
          <ol
            class="wz-picks"
            cdkDropList
            [cdkDropListData]="team.id"
            [cdkDropListDisabled]="w.locked()"
            [cdkDropListSortPredicate]="belowCaptain"
            (cdkDropListDropped)="dropped($event)"
          >
            @for (p of w.picksOf(team.id); track p.row.id; let i = $index) {
              @let r = p.row;
              <li
                class="wz-pick-row"
                cdkDrag
                cdkDragLockAxis="y"
                [cdkDragDisabled]="r.isCaptain"
                [class.cap]="r.isCaptain"
                [style.--team]="w.teamColor(team.id)"
              >
                @if (r.isCaptain) {
                  <span class="wz-order">
                    <sfl-icon
                      name="captain"
                      [size]="14"
                    />
                  </span>
                } @else {
                  <button
                    class="wz-order"
                    type="button"
                    cdkDragHandle
                    [attr.data-pick]="r.id"
                    [attr.aria-label]="
                      'Pick ' +
                      p.pick +
                      ': ' +
                      adminNameOf(r.playerData) +
                      '. Drag, or press arrow up or down to move'
                    "
                    [attr.title]="
                      'Pick ' + p.pick + ' · drag to change the order'
                    "
                    (keydown.arrowup)="
                      moveByKey($event, team.id, i, i - 1, r.id)
                    "
                    (keydown.arrowdown)="
                      moveByKey($event, team.id, i, i + 1, r.id)
                    "
                  >
                    {{ p.pick }}
                  </button>
                }
                <span class="k-grow">
                  @if (r.isCaptain) {
                    <span class="wz-cap-label">Captain</span>
                  }
                  <span>
                    @let who = w.person(r);
                    <sfl-person-name
                      [name]="who.name"
                      [nickname]="who.nickname"
                      [surname]="who.surname"
                      [text]="adminNameOf(r.playerData)"
                    />
                    &ngsp;
                    @if (w.isInvited(r.playerId)) {
                      <sfl-badge tone="outline">Invited</sfl-badge>
                    }
                    @if (r.isDual) {
                      <span class="wz-dual">transfer</span>
                    }
                  </span>
                </span>
                @if (w.hasPositions()) {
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
                }
                <sfl-wizard-todo-flag
                  [playerId]="r.playerId"
                  [name]="adminNameOf(r.playerData)"
                />
                @if (!r.isCaptain && !r.isDual) {
                  <button
                    class="wz-act"
                    type="button"
                    [attr.aria-label]="
                      'Add ' +
                      adminNameOf(r.playerData) +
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
                      [size]="18"
                    />
                  </button>
                }
                @if (!r.isCaptain) {
                  <button
                    class="wz-act remove"
                    type="button"
                    [attr.aria-label]="
                      'Remove ' +
                      adminNameOf(r.playerData) +
                      ' from ' +
                      w.teamName(team.id)
                    "
                    [attr.title]="'Remove from ' + w.teamName(team.id)"
                    (click)="w.removeFromTeam(r)"
                  >
                    <sfl-icon
                      name="remove-player"
                      [size]="18"
                    />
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
  protected readonly adminNameOf = adminNameOf;
  protected readonly w = inject(WizardState);
  private readonly dialog = inject(MatDialog);
  protected readonly filters = PLAYER_FILTERS;
  /** The toolbar of the step is fixed at the bottom: the picker opens above it. */
  protected readonly overToolbar = 96;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Nobody is dropped above the captain: he is the first row of his team. */
  protected readonly belowCaptain = (
    index: number,
    _drag: CdkDrag,
    drop: CdkDropList<string>,
  ) => index > 0 || !this.w.captainOf(drop.data);

  protected dropped(event: CdkDragDrop<string>) {
    this.w.movePick(
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
  }
  /** The keyboard way of the drag (WCAG 2.1.1); the focus stays on the moved pick. */
  protected moveByKey(
    event: Event,
    teamId: string,
    from: number,
    to: number,
    rowId: string,
  ) {
    event.preventDefault();
    this.w.movePick(teamId, from, to);
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[data-pick="${rowId}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }

  private readonly search = viewChild<ElementRef<HTMLInputElement>>('search');

  /** A pick puts the cursor back into the search. */
  protected pickTo(playerId: string, teamId: string) {
    this.w.pickTo(playerId, teamId);
    this.search()?.nativeElement.focus();
  }
  /** The cursor waits in the search: Enter picks the one just added. */
  protected addPlayer() {
    this.dialog
      .open<QuickAddPlayerDialogComponent, QuickAddData, string>(
        QuickAddPlayerDialogComponent,
        {
          data: { nickname: this.w.nicknameToAdd() },
          width: '920px',
          maxWidth: '95vw',
        },
      )
      .afterClosed()
      .subscribe(called => {
        if (called) this.w.offerAdded(called);
        this.search()?.nativeElement.focus();
      });
  }
  protected pickFirst() {
    const first = this.w.pool()[0];
    const team = this.w.nextTeam();
    if (first && team) this.pickTo(first.id, team.id);
  }
}
