import { MVP_PLACES } from '@sfl/schemas';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The table of the players of the game (board Stats): one block per team, the captain first.
 * On the statistics step every number has − and +; on the review it is read only.
 */
@Component({
  selector: 'sfl-wizard-stats-table',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    /* The table grows down with the page: a scroll box would also clip the position menu.
       Only where the table cannot fit beside the admin menu does it scroll sideways. */
    @media (max-width: 1199px) {
      .wz-scroll {
        overflow-x: auto;
      }
    }
    .wz-stats {
      table-layout: fixed;
      min-width: 904px;
    }
    .wz-stats .c-player {
      width: 20%;
    }
    .wz-stats .c-pos {
      width: 248px;
    }
    /* MVP medals from S26/27 (S10.101): a pressed medal in its colour, the others faint */
    .wz-medals {
      display: inline-flex;
      gap: 2px;
    }
    .wz-medal {
      display: inline-grid;
      place-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius-pill);
      background: transparent;
      cursor: pointer;
    }
    button.wz-medal {
      opacity: 0.35;
    }
    button.wz-medal.on,
    button.wz-medal:hover,
    button.wz-medal:focus-visible {
      opacity: 1;
    }
    button.wz-medal.on {
      background: var(--sfl-chip);
    }
    .wz-medal.m1 {
      color: var(--sfl-gold);
    }
    .wz-medal.m2 {
      color: var(--sfl-silver);
    }
    .wz-medal.m3 {
      color: var(--sfl-bronze);
    }
    .wz-stats .c-mvp {
      width: 64px;
    }
    .wz-stats th,
    .wz-stats td {
      text-align: center;
      vertical-align: middle;
    }
    .wz-stats th.c-player,
    .wz-stats .wz-name {
      text-align: left;
    }
    .wz-stats td {
      padding: 8px 4px;
    }
    .wz-stats td:nth-child(2) {
      padding-inline: 8px 12px;
    }
    .wz-stats .wz-groups th:nth-child(2) {
      text-align: right;
      padding-right: 12px;
    }
    .wz-stats td:nth-child(2) sfl-position-badge {
      display: flex;
      justify-content: flex-end;
    }
    .wz-stats col.g-goals {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-accent) 5%, transparent);
    }
    .wz-stats col.g-assist {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-sea) 55%, transparent);
    }
    .wz-stats col.g-own {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-neg) 14%, transparent);
    }
    .wz-stats th.g-own {
      color: var(--sfl-neg);
    }
    .wz-groups th {
      border-bottom: 0;
      font-size: var(--sfl-fs-label);
      white-space: normal;
      line-height: 1.2;
    }
    .wz-groups th.g-title {
      color: var(--sfl-accent);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding-bottom: 2px;
    }
    .wz-stats thead th {
      vertical-align: bottom;
    }
    .wz-stats thead sfl-icon {
      display: block;
      margin: 0 auto 2px;
    }
    .wz-col-label {
      display: block;
      font-size: var(--sfl-fs-label);
      font-weight: 500;
      line-height: 1.2;
      text-transform: none;
      letter-spacing: 0;
    }
    .wz-kinds th {
      padding-top: 0;
      color: var(--sfl-accent);
    }
    .wz-stats th.g-assist {
      color: var(--sfl-text);
    }
    .wz-team-row th {
      padding: 8px 12px;
      text-align: left;
      color: var(--team);
      border-left: 4px solid var(--team);
      background: var(--sfl-surface-2);
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
    }
    .wz-team-rows td:first-child {
      border-left: 4px solid color-mix(in srgb, var(--team) 45%, transparent);
      padding-left: 12px;
    }
    tr.wz-bad td:first-child {
      border-left-style: dashed;
    }
    .wz-name {
      display: flex;
      gap: 8px;
      align-items: center;
      min-width: 0;
    }
    .wz-name sfl-icon {
      color: var(--team);
    }
    .wz-no {
      flex: 0 0 24px;
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .wz-nick {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wz-dual {
      padding: 0 6px;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .wz-step {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .wz-step button {
      width: 28px;
      height: 32px;
      border: 0;
      background: none;
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-body) var(--sfl-font-body);
      cursor: pointer;
    }
    .wz-step button:hover:not(:disabled) {
      background: var(--sfl-chip);
    }
    .wz-step button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: -2px;
    }
    .wz-step button:disabled {
      color: var(--sfl-muted);
      opacity: 0.4;
      cursor: not-allowed;
    }
    .wz-step output,
    .wz-val {
      min-width: 22px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      color: var(--sfl-muted);
    }
    .wz-step output.on,
    .wz-val.on {
      color: var(--sfl-text);
    }
    .g-own .wz-step output.on,
    .g-own .wz-val.on {
      color: var(--sfl-neg);
    }
    /* Points of the review: the row, the team and the game (GLOSSARY: Очки игрока) */
    .wz-stats .c-points {
      width: 84px;
    }
    .wz-pts {
      font: 700 var(--sfl-fs-body) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-accent);
    }
    .wz-pts-bonus {
      display: block;
      font-size: var(--sfl-fs-label);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-muted);
    }
    .wz-total th,
    .wz-total td {
      border-top: 1px solid var(--sfl-border);
      background: var(--sfl-surface-2);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .wz-total th {
      text-align: left;
      padding-left: 12px;
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-game-total th,
    .wz-game-total td {
      border-top: 2px solid var(--sfl-accent);
    }
  `,
  template: `
    <div class="wz-scroll">
      <table
        class="k-table wz-stats"
        [class.wz-readonly]="readonly()"
        [attr.aria-label]="
          readonly() ? 'Final statistics of the players' : 'Players of the game'
        "
      >
        <colgroup>
          <col class="c-player" />
          <col class="c-pos" />
          <col
            span="3"
            class="g-goals"
          />
          <col class="g-assist" />
          <col class="g-own" />
          <col
            class="c-mvp"
            [style.width.px]="w.medals() ? 94 : null"
          />
          @if (readonly()) {
            <col class="c-points" />
          }
        </colgroup>
        <thead>
          <tr class="wz-groups">
            <th
              rowspan="2"
              scope="col"
              class="c-player"
            >
              Player
            </th>
            <th
              rowspan="2"
              scope="col"
              title="Position"
            >
              <sfl-icon
                name="position"
                [size]="18"
              />
              <span class="wz-col-label">Position</span>
            </th>
            <th
              colspan="3"
              scope="colgroup"
              class="g-goals g-title"
            >
              Goals to the rivals
            </th>
            <th
              rowspan="2"
              scope="col"
              class="g-assist"
              title="Assists"
            >
              <sfl-icon
                name="assist"
                [size]="18"
              />
              <span class="wz-col-label">Assists</span>
            </th>
            <th
              rowspan="2"
              scope="col"
              class="g-own"
              title="Goals into the own net"
            >
              <sfl-icon
                name="own-goal"
                [size]="18"
              />
              <span class="wz-col-label">Own goal</span>
            </th>
            <th
              rowspan="2"
              scope="col"
              title="MVP"
            >
              <sfl-icon
                name="mvp"
                [size]="18"
              />
              <span class="wz-col-label">MVP</span>
            </th>
            @if (readonly()) {
              <th
                rowspan="2"
                scope="col"
                class="c-points"
                [title]="pointsTip()"
              >
                <span class="wz-col-label">Points</span>
              </th>
            }
          </tr>
          <tr class="wz-kinds">
            @for (f of w.fields; track f.key) {
              @if (f.group === 'g-goals') {
                <th
                  scope="col"
                  [class]="f.group"
                  [attr.title]="f.label"
                >
                  <sfl-icon
                    [name]="f.icon"
                    [size]="18"
                  />
                  <span class="wz-col-label">{{ f.short }}</span>
                  <span class="k-visually-hidden">{{ f.label }}</span>
                </th>
              }
            }
          </tr>
        </thead>
        @for (team of w.teams(); track team.id; let ti = $index) {
          <tbody
            class="wz-team-rows"
            [style.--team]="w.teamColor(team.id)"
          >
            <tr class="wz-team-row">
              <th
                [attr.colspan]="readonly() ? 9 : 8"
                scope="rowgroup"
              >
                {{ w.teamName(team.id) }} ·
                {{ w.rowsOf(team.id).length }} players ·
                {{ w.summary().sides[ti]?.goals ?? 0 }} goals
              </th>
            </tr>
            @for (r of w.orderedRowsOf(team.id); track r.id) {
              <tr [class.wz-bad]="!r.position">
                <td>
                  <div class="wz-name">
                    <span class="wz-no">{{ r.playerData.number ?? '' }}</span>
                    @if (r.isCaptain) {
                      <sfl-icon
                        name="captain"
                        [size]="14"
                      />
                    }
                    <span class="wz-nick">{{ r.playerData.nickname }}</span>
                    @if (r.isDual) {
                      <span class="wz-dual">dual</span>
                    }
                    @if (r.isCaptain) {
                      <span class="k-visually-hidden">(captain)</span>
                    }
                  </div>
                </td>
                <td>
                  @if (readonly()) {
                    <sfl-position-badge
                      [role]="r.position"
                      [detail]="r.positionDetail"
                      team="var(--team)"
                    />
                  } @else {
                    <sfl-position-select
                      [fill]="true"
                      [label]="'Position of ' + r.playerData.nickname"
                      [value]="r.position ?? ''"
                      [detail]="r.positionDetail ?? ''"
                      (picked)="
                        w.store.changePosition(
                          r,
                          $any($event.role),
                          $any($event.detail) || null
                        )
                      "
                    />
                  }
                </td>
                @for (f of w.fields; track f.key) {
                  <td [class]="f.group">
                    @if (readonly()) {
                      <span
                        class="wz-val"
                        [class.on]="!!r[f.key]"
                      >
                        {{ r[f.key] ?? 0 }}
                      </span>
                    } @else {
                      <span class="wz-step">
                        <button
                          type="button"
                          [disabled]="!r[f.key]"
                          [attr.aria-label]="
                            'Remove one ' +
                            f.one +
                            ' for ' +
                            r.playerData.nickname
                          "
                          (click)="w.stepStat(r, f.key, -1)"
                        >
                          −
                        </button>
                        <output
                          [class.on]="!!r[f.key]"
                          [attr.aria-label]="
                            f.label + ' of ' + r.playerData.nickname
                          "
                        >
                          {{ r[f.key] ?? 0 }}
                        </output>
                        <button
                          type="button"
                          [attr.aria-label]="
                            'Add one ' + f.one + ' for ' + r.playerData.nickname
                          "
                          (click)="w.stepStat(r, f.key, 1)"
                        >
                          +
                        </button>
                      </span>
                    }
                  </td>
                }
                <td>
                  @if (w.medals()) {
                    <span
                      class="wz-medals"
                      role="group"
                      [attr.aria-label]="
                        'MVP medal of ' + r.playerData.nickname
                      "
                    >
                      <!-- An MVP saved before the medals in a game of S26/27: shown, to be given a medal or taken back -->
                      @if (r.isMVP && !r.mvpPlace) {
                        @if (readonly()) {
                          <sfl-icon
                            name="mvp"
                            [size]="16"
                          />
                          <span class="k-visually-hidden">
                            MVP without a medal
                          </span>
                        } @else {
                          <button
                            type="button"
                            class="wz-medal wz-medal-old on"
                            [attr.aria-label]="
                              'MVP without a medal, take it back: ' +
                              r.playerData.nickname
                            "
                            title="MVP without a medal: give a medal, or press to take it back"
                            (click)="w.store.setMvpPlace(r, null)"
                          >
                            <sfl-icon
                              name="mvp"
                              [size]="16"
                            />
                          </button>
                        }
                      }
                      @for (place of places; track place) {
                        @if (readonly()) {
                          @if (r.mvpPlace === place) {
                            <sfl-icon
                              [class]="'wz-medal m' + place"
                              [name]="'medal-' + place"
                              [size]="20"
                            />
                            <span class="k-visually-hidden">
                              {{ w.medalNames[place] }} MVP
                            </span>
                          }
                        } @else {
                          <button
                            type="button"
                            [class]="'wz-medal m' + place"
                            [class.on]="r.mvpPlace === place"
                            [attr.aria-pressed]="r.mvpPlace === place"
                            [attr.aria-label]="
                              w.medalNames[place] +
                              ' MVP: ' +
                              r.playerData.nickname
                            "
                            [title]="
                              (r.mvpPlace === place
                                ? 'Take the ' + w.medalNames[place] + ' back'
                                : w.medalNames[place] + ' MVP') +
                              (w.mvpHints().get(r.playerId)
                                ? ' · ' + w.mvpHints().get(r.playerId)
                                : '')
                            "
                            (click)="w.setMedal(r, place)"
                          >
                            <sfl-icon
                              [name]="'medal-' + place"
                              [size]="20"
                            />
                          </button>
                        }
                      }
                    </span>
                  } @else if (readonly()) {
                    @if (r.isMVP) {
                      <sfl-icon
                        name="mvp"
                        [size]="16"
                      />
                      <span class="k-visually-hidden">MVP</span>
                    }
                  } @else {
                    <input
                      class="k-box"
                      type="checkbox"
                      [checked]="r.isMVP"
                      [title]="
                        w.mvpHints().get(r.playerId) ?? 'Tick to make MVP'
                      "
                      [attr.aria-label]="'MVP ' + r.playerData.nickname"
                      (change)="w.tickMvp(r)"
                    />
                  }
                </td>
                @if (readonly()) {
                  @let p = w.points().rows.get(r.id);
                  <td
                    class="c-points"
                    data-points
                  >
                    <span class="wz-pts">{{ p?.points ?? 0 }}</span>
                    @if (w.points().positional) {
                      <span class="wz-pts-bonus">
                        {{ p?.base ?? 0 }} · {{ signed(p?.bonus ?? 0) }}
                      </span>
                    }
                  </td>
                }
              </tr>
            }
            @if (readonly()) {
              @let t = w.points().teams.get(team.id);
              <tr
                class="wz-total"
                data-team-total
              >
                <th
                  scope="row"
                  colspan="2"
                >
                  Team total
                </th>
                @for (f of w.fields; track f.key) {
                  <td [class]="f.group">{{ t?.[f.key] ?? 0 }}</td>
                }
                <td></td>
                <td class="c-points">
                  <span class="wz-pts">{{ t?.['points'] ?? 0 }}</span>
                </td>
              </tr>
            }
          </tbody>
        }
        @if (readonly()) {
          <tfoot>
            <tr
              class="wz-total wz-game-total"
              data-game-total
            >
              <th
                scope="row"
                colspan="8"
              >
                Game total · {{ w.rating.system() }}
              </th>
              <td class="c-points">
                <span class="wz-pts">{{ w.points().game }}</span>
              </td>
            </tr>
          </tfoot>
        }
      </table>
    </div>
  `,
})
export class WizardStatsTableComponent {
  protected readonly places = MVP_PLACES;
  protected readonly w = inject(WizardState);
  readonly readonly = input(false);
  protected readonly pointsTip = computed(
    () =>
      'Points: goals (head ×2), assists (before a head goal ×2), minus own goals' +
      (this.w.points().positional
        ? ', and the bonus of the position for the result: GK ±4, DEF ±3, MID ±2, FWD ±1; none in a draw or for a dual player'
        : ''),
  );
  protected signed(n: number) {
    return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
  }
}
