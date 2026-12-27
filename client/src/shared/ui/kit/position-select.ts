import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
  type ViewportMargin,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  detailsOf,
  EnumPlayerPosition,
  isValidPosition,
  roleInfo,
  POSITION_ROLES,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { positionText } from '@shared/lib/position-text';
import { BeachPitchComponent } from './beach-pitch';
import {
  moveCursor,
  positionGrid,
  sectorLines,
  type PositionCell,
} from './position-grid';
import { chosenPosition, positionKey, togglePosition } from './position-choice';
import { PositionTileComponent } from './position-tile';

export interface PositionOption {
  code: string;
  icon: string;
}

/** Roles from the catalogue of `@sfl/schemas` (GLOSSARY: Position); drawn as tiles of the board (S10.113). */
export const POSITIONS: readonly PositionOption[] = POSITION_ROLES.map(r => ({
  code: r.code,
  icon: r.icon,
}));

type PositionPair = Pick<PositionCell, 'role' | 'detail'>;

/** The pitch is drawn under the rows of the sides: the row of roles stays above it. */
const PITCH_LINE = 2;

/** Below the button when it fits, else above it; then aligned to the right edge. */
const AROUND: ConnectedPosition[] = [
  {
    originX: 'start',
    originY: 'bottom',
    overlayX: 'start',
    overlayY: 'top',
    offsetY: 4,
  },
  {
    originX: 'start',
    originY: 'top',
    overlayX: 'start',
    overlayY: 'bottom',
    offsetY: -4,
  },
  {
    originX: 'end',
    originY: 'bottom',
    overlayX: 'end',
    overlayY: 'top',
    offsetY: 4,
  },
  {
    originX: 'end',
    originY: 'top',
    overlayX: 'end',
    overlayY: 'bottom',
    offsetY: -4,
  },
];

let seq = 0;

/**
 * Position picker: a button with a grid popup (WAI-ARIA combobox), so the choice can show the tiles,
 * which a native `<select>` cannot. The popup is the beach pitch (S10.129): the dunes on top, the
 * sea below, from the own goal to the attack, with the roles alone above their tinted columns. It
 * opens in an overlay, so no scroll box clips it, and turns up when the space below is short.
 * On a phone it is replaced with a row of large buttons (S10.28). The tile never carries the
 * meaning alone: the name is in the label of the cell and in its tooltip.
 *
 * With `multiple` it is a filter (S10.84): the popup stays open, `values` holds the keys of the
 * chosen roles, directions and "no position" (`position-choice.ts`), empty means every position.
 */
@Component({
  selector: 'sfl-position-select',
  imports: [
    BeachPitchComponent,
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    PositionTileComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.fill]': 'fill()',
    '(focusout)': 'onFocusOut($event)',
    '(document:click)': 'onDocClick($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }
    :host(.fill) {
      display: block;
    }
    :host(.fill) .trigger {
      width: 100%;
      min-width: 0;
    }
    :host(.fill) .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .trigger {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 150px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: inherit;
      cursor: pointer;
      text-align: left;
    }
    .trigger:focus-visible,
    .big:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .trigger.bad,
    .row.bad .big {
      border-color: var(--sfl-neg);
    }
    .code {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .name {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .tiles {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
      padding: 6px 0;
    }
    .err {
      display: block;
      margin-top: 4px;
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-xs);
    }
    .field {
      display: grid;
      grid-template-rows: auto 18px repeat(3, 48px) 18px;
      gap: 6px;
      padding: 10px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      box-shadow: 0 12px 28px rgb(0 0 0 / 50%);
    }
    .field [role='row'] {
      display: contents;
    }
    .pitch {
      grid-column: 1 / -1;
    }
    /* The sectors of the roles: a light tint of each column on the pitch */
    .zone {
      pointer-events: none;
      border-radius: var(--sfl-radius);
    }
    .zone[data-role='DEF'] {
      background: color-mix(in srgb, var(--sfl-sector-def) 9%, transparent);
    }
    .zone[data-role='MID'] {
      background: color-mix(in srgb, var(--sfl-sector-mid) 7%, transparent);
    }
    .zone[data-role='FWD'] {
      background: color-mix(in srgb, var(--sfl-sector-fwd) 9%, transparent);
    }
    /* Fine dashed lines between the cells, drawn in the middle of the gap */
    .sector {
      --line: color-mix(in srgb, var(--sfl-text) 16%, transparent);
      pointer-events: none;
    }
    .sector.v {
      justify-self: start;
      width: 1px;
      transform: translateX(-3.5px);
      background: repeating-linear-gradient(
        to bottom,
        var(--line) 0 3px,
        transparent 3px 7px
      );
    }
    .sector.h {
      align-self: start;
      height: 1px;
      margin-left: -3.5px;
      transform: translateY(-3.5px);
      background: repeating-linear-gradient(
        to right,
        var(--line) 0 3px,
        transparent 3px 7px
      );
    }
    .cell {
      z-index: 1;
      display: flex;
      flex-direction: column;
      gap: 3px;
      align-items: center;
      justify-content: center;
      min-width: 48px;
      padding: 4px;
      border-radius: var(--sfl-radius);
      color: var(--sfl-muted);
      cursor: pointer;
    }
    .cell sfl-position-tile {
      font-size: var(--sfl-fs-body);
    }
    .cell.active,
    .cell:hover {
      background: color-mix(in srgb, var(--sfl-text) 14%, transparent);
    }
    .cell[aria-disabled='true'] {
      opacity: 0.4;
      cursor: default;
    }
    /* How many players the choice has, under its tile */
    .n {
      color: var(--sfl-text);
      font-size: var(--sfl-fs-label);
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .big .n,
    .chip .n {
      color: inherit;
    }
    .big[aria-checked='mixed'] {
      border-color: var(--sfl-accent);
    }
    .big:disabled,
    .chip:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .cell[aria-selected='true'] {
      box-shadow: inset 0 0 0 2px var(--sfl-accent);
    }
    .row {
      display: none;
      gap: 8px;
    }
    .big {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 56px;
      min-height: 56px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .big[aria-checked='true'] {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    .details {
      display: none;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: var(--sfl-target);
      padding: 0 10px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .chip:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .chip[aria-checked='true'] {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    @media (max-width: 640px) {
      .trigger {
        display: none;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
      }
      /* The four roles and "None" of a filter stay on one line */
      .row.many {
        gap: 6px;
      }
      .many .big {
        flex: 1 1 0;
        min-width: 40px;
      }
      .details {
        display: flex;
      }
    }
  `,
  template: `
    <button
      type="button"
      class="trigger"
      [class.bad]="invalid()"
      role="combobox"
      aria-haspopup="grid"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      [attr.aria-controls]="open() ? uid + '-list' : null"
      [attr.aria-describedby]="invalid() ? uid + '-err' : null"
      [attr.aria-expanded]="open()"
      [attr.aria-activedescendant]="open() ? uid + '-' + active() : null"
      [attr.aria-label]="heading() + ': ' + (names() || empty())"
      [attr.title]="names() || null"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [disabled]="disabled()"
      (click)="toggle()"
      (keydown)="onKey($event)"
    >
      @if (chosen().length) {
        <span class="tiles">
          @for (c of chosen(); track c.key) {
            @if (c.role) {
              <sfl-position-tile
                class="code"
                [role]="c.role"
                [detail]="c.detail"
              />
            } @else {
              <span class="name">{{ t().position.nobody }}</span>
            }
          }
        </span>
      } @else if (current(); as c) {
        <sfl-position-tile
          class="code"
          [role]="c.role"
          [detail]="c.detail"
        />
        <span class="name">{{ c.name }}</span>
      } @else {
        <span class="name">{{ placeholder() }}</span>
      }
    </button>
    <ng-template
      cdkConnectedOverlay
      cdkConnectedOverlayUsePopover="inline"
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="open()"
      [cdkConnectedOverlayPositions]="around"
      [cdkConnectedOverlayViewportMargin]="margin()"
      (detach)="open.set(false)"
    >
      <div
        #panel
        class="field"
        role="grid"
        [attr.aria-multiselectable]="multiple() ? 'true' : null"
        [id]="uid + '-list'"
        [attr.aria-label]="heading()"
        [style.grid-template-columns]="columns"
        (mousedown)="$event.preventDefault()"
      >
        <sfl-beach-pitch
          class="pitch"
          seaAt="bottom"
          [style.grid-row]="pitchRows"
        />
        @for (z of zones; track z.role) {
          <span
            class="zone"
            [attr.data-role]="z.role"
            [style.grid-column]="z.gridColumn"
            [style.grid-row]="sideRows"
          ></span>
        }
        @for (l of sectors.cols; track l) {
          <span
            class="sector v"
            data-sector
            [style.grid-column]="l"
            [style.grid-row]="sideRows"
          ></span>
        }
        @for (l of sectors.rows; track l) {
          <span
            class="sector h"
            data-sector
            [style.grid-row]="l"
            [style.grid-column]="sectors.across"
          ></span>
        }
        @for (r of rows; track r.row) {
          <div role="row">
            @for (c of r.cells; track c.index) {
              <div
                class="cell"
                role="gridcell"
                tabindex="-1"
                [id]="uid + '-' + c.index"
                [style.grid-row]="c.gridRow"
                [style.grid-column]="c.gridColumn"
                [class.active]="c.index === active()"
                [attr.aria-selected]="isChosen(c)"
                [attr.aria-disabled]="isOff(c) ? 'true' : null"
                [attr.aria-label]="
                  withCount(name(c.role, c.detail), c.role, c.detail)
                "
                [attr.title]="name(c.role, c.detail)"
                [attr.data-code]="c.role ? c.role + ':' + c.detail : ''"
                (click)="pickCell(c)"
                (keydown.enter)="pickCell(c)"
              >
                @if (c.role) {
                  <sfl-position-tile
                    [role]="c.role"
                    [detail]="c.detail"
                  />
                } @else {
                  <span aria-hidden="true">—</span>
                }
                @if (countOf(c.role, c.detail); as n) {
                  <span
                    class="n"
                    aria-hidden="true"
                  >
                    {{ n }}
                  </span>
                }
              </div>
            }
          </div>
        }
      </div>
    </ng-template>
    <div
      class="row"
      [class.many]="multiple()"
      [class.bad]="invalid()"
      [attr.role]="multiple() ? 'group' : 'radiogroup'"
      [attr.aria-invalid]="invalid() ? 'true' : null"
      [attr.aria-describedby]="invalid() ? uid + '-err' : null"
      [attr.aria-label]="heading()"
    >
      @for (o of positions; track o.code) {
        <button
          type="button"
          class="big"
          [attr.role]="multiple() ? 'checkbox' : 'radio'"
          [attr.aria-checked]="roleState(o.code)"
          [attr.aria-label]="withCount(name(o.code), o.code, '')"
          [disabled]="
            disabled() ||
            (roleState(o.code) === 'false' &&
              isOff({ role: o.code, detail: '' }))
          "
          (click)="pick(o.code)"
        >
          <sfl-position-tile [role]="o.code" />
          @if (countOf(o.code, ''); as n) {
            <span
              class="n"
              aria-hidden="true"
            >
              {{ n }}
            </span>
          }
        </button>
      }
      @if (multiple()) {
        <button
          type="button"
          class="big"
          role="checkbox"
          [attr.aria-checked]="isChosen(nobody) ? 'true' : 'false'"
          [attr.aria-label]="withCount(name(''), '', '')"
          [disabled]="disabled() || isOff(nobody)"
          (click)="pick('')"
        >
          {{ t().position.nobody }}
          @if (countOf('', ''); as n) {
            <span
              class="n"
              aria-hidden="true"
            >
              {{ n }}
            </span>
          }
        </button>
      }
    </div>
    @if (detailOptions().length) {
      <div
        class="details"
        [attr.role]="multiple() ? 'group' : 'radiogroup'"
        [attr.aria-label]="t().position.direction"
      >
        @for (d of detailOptions(); track d.short) {
          <button
            type="button"
            class="chip"
            [attr.role]="multiple() ? 'checkbox' : 'radio'"
            [attr.aria-checked]="
              isChosen({ role: d.role, detail: d.code }) ? 'true' : 'false'
            "
            [attr.aria-label]="withCount(name(d.role, d.code), d.role, d.code)"
            [attr.title]="name(d.role, d.code)"
            [disabled]="disabled() || isOff({ role: d.role, detail: d.code })"
            (click)="pickDetail(d.role, d.code)"
          >
            <sfl-position-tile
              class="chip-code"
              [role]="d.role"
              [detail]="d.code"
            />
            @if (countOf(d.role, d.code); as n) {
              <span
                class="n"
                aria-hidden="true"
              >
                {{ n }}
              </span>
            }
          </button>
        }
      </div>
    }
    @if (missingDetail()) {
      <span
        class="err"
        role="alert"
      >
        {{ t().position.chooseDirection }}
      </span>
    }
    @if (invalid()) {
      <span
        class="err"
        [id]="uid + '-err'"
      >
        {{ t().position.choosePosition }}
      </span>
    }
  `,
})
export class PositionSelectComponent {
  /** Code of the position, empty string when none. */
  readonly value = model('');
  /** Direction inside the role (SEA, HOLD, CENTER, ATTACK, DUNE), empty string when none. */
  readonly detail = model('');
  /** Several positions for a filter: `values` instead of `value` and `detail`. */
  readonly multiple = input(false);
  /** Keys of the chosen: a role (`DEF`), a code of a direction (`DS`) or `None`; empty is every position. */
  readonly values = model<readonly string[]>([]);
  /** Players of each key: shown in the cells, and a key without players cannot be added. */
  readonly counts = input<Readonly<Record<string, number>> | null>(null);
  /** Empty: "Position" in the language of the page. */
  readonly label = input('');
  /** Text of the button with no position: a filter tells «no filter» from «players without one». */
  readonly placeholder = input('—');
  readonly invalid = input(false);
  /** Takes the whole width of its cell: a column of pickers has one width and one edge. */
  readonly fill = input(false);
  /**
   * The direction is optional now and becomes mandatory after S27: the switch is off until then.
   * When on, a role that has directions asks for one.
   */
  readonly requireDetail = input(false);
  readonly disabled = input(false);

  /**
   * Room kept free at the bottom of the screen, in px, for a bar fixed there (the toolbar of the
   * wizard): the popup turns up before it would slip under it.
   */
  readonly bottomInset = input(8);

  protected readonly t = KIT_TEXTS;
  protected readonly name = positionText;
  protected readonly uid = `sfl-pos-${++seq}`;
  protected readonly positions = POSITIONS;
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  readonly picked = output<{ role: string; detail: string }>();

  protected readonly around = AROUND;
  protected readonly margin = computed<ViewportMargin>(() => ({
    top: 8,
    start: 8,
    end: 8,
    bottom: this.bottomInset(),
  }));
  private readonly grid = positionGrid();
  /** The cells with their place in the CSS grid: a padding column on each side of the pitch. */
  protected readonly rows = [0, 1, 2, 3].map(row => ({
    row,
    cells: this.grid
      .map((c, index) => ({
        ...c,
        index,
        gridRow: `${c.row === 0 ? 1 : c.row + PITCH_LINE} / span ${c.rowSpan}`,
        gridColumn: `${c.col + 2} / span ${c.colSpan}`,
      }))
      .filter(c => c.row === row),
  }));
  protected readonly columns = `8px repeat(${Math.max(
    ...this.grid.map(c => c.col + c.colSpan),
  )}, minmax(52px, auto)) 8px`;
  protected readonly pitchRows = `${PITCH_LINE} / span 5`;
  /** The rows of the sides (sea, centre, dune) without the strips of the waves and the dune. */
  protected readonly sideRows = `${PITCH_LINE + 1} / span 3`;
  /** Grid lines of the sectors, counted as the cells: the padding column and the row of roles first. */
  protected readonly sectors = (() => {
    const { cols, rows } = sectorLines(this.grid);
    return {
      cols: cols.map(c => `${c + 2} / span 1`),
      rows: rows.map(r => `${r + PITCH_LINE} / span 1`),
      // The goalkeeper stands on all three sides: the lines of the sides start after him
      across: `${(cols[0] ?? 0) + 2} / -1`,
    };
  })();
  /** The roles with directions: each tints its columns on the pitch, under its tile alone. */
  protected readonly zones = this.rows[0].cells
    .filter(c => c.role)
    .map(c => ({ role: c.role, gridColumn: c.gridColumn }));
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected readonly nobody = { role: '', detail: '' };
  /** The chosen of several, in the order they were picked. */
  protected readonly chosen = computed(() =>
    this.multiple() ? this.values().map(chosenPosition) : [],
  );
  /** Of several: the directions of every role that is chosen, whole or by a direction. */
  protected readonly detailOptions = computed(() => {
    if (!this.multiple()) return detailsOf(this.value() as EnumPlayerPosition);
    const roles = new Set(this.chosen().map(c => c.role));
    return POSITION_ROLES.filter(r => roles.has(r.code)).flatMap(r =>
      detailsOf(r.code),
    );
  });
  /** What the button shows: the direction when there is one, else the role. */
  protected readonly current = computed(() => {
    const role = roleInfo(this.value());
    if (!role) return null;
    const detail = detailsOf(role.code).find(d => d.code === this.detail());
    return {
      role: role.code as string,
      detail: detail?.code ?? '',
      name: positionText(role.code, detail?.code),
    };
  });
  protected readonly heading = computed(
    () => this.label() || this.t().position.label,
  );
  protected readonly missingDetail = computed(
    () =>
      !this.multiple() &&
      this.requireDetail() &&
      this.detailOptions().length > 0 &&
      !this.detail(),
  );
  protected readonly chosenName = computed(() =>
    this.value() ? positionText(this.value(), this.detail()) : '',
  );
  protected readonly names = computed(() =>
    this.multiple()
      ? this.chosen()
          .map(c => c.name)
          .join(', ')
      : this.chosenName(),
  );
  /** Read out when empty: the placeholder, or «none» when it is only a dash. */
  protected readonly empty = computed(() =>
    this.placeholder() === '—' ? this.t().position.none : this.placeholder(),
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected onFocusOut(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && !this.inside(next)) this.open.set(false);
  }

  protected onDocClick(e: Event) {
    if (!this.inside(e.target as Node)) this.open.set(false);
  }

  /** The popup is in an overlay: outside the host when the browser has no popover. */
  private inside(node: Node) {
    return (
      this.host.nativeElement.contains(node) ||
      !!this.panel()?.nativeElement.contains(node)
    );
  }

  protected toggle() {
    if (this.open()) this.open.set(false);
    else this.show();
  }

  protected isChosen(c: PositionPair) {
    if (this.multiple())
      return this.values().includes(positionKey(c.role, c.detail));
    return c.role === this.value() && c.detail === this.detail();
  }

  /** Of a role on a phone: `mixed` when only some of its directions are chosen. */
  protected roleState(role: string): 'true' | 'false' | 'mixed' {
    if (!this.multiple()) return role === this.value() ? 'true' : 'false';
    if (this.values().includes(role)) return 'true';
    return this.chosen().some(c => c.role === role) ? 'mixed' : 'false';
  }

  protected countOf(role: string, detail: string) {
    return this.counts()?.[positionKey(role, detail)] ?? 0;
  }

  protected withCount(name: string, role: string, detail: string) {
    if (!this.counts()) return name;
    const n = this.countOf(role, detail);
    return `${name}, ${LEAGUE_TEXTS().players(n)}`;
  }

  /** Nobody has it: it cannot be added, a chosen one can still be taken away. */
  protected isOff(c: PositionPair) {
    return (
      !!this.counts() && !this.countOf(c.role, c.detail) && !this.isChosen(c)
    );
  }

  private toggleKey(role: string, detail: string) {
    if (this.isOff({ role, detail })) return;
    this.values.update(v => togglePosition(v, positionKey(role, detail)));
  }

  protected pickCell(c: PositionCell) {
    this.pick(c.role, c.detail);
  }

  /** Without `detail` the direction stays when it still belongs to the new role, else it goes. */
  protected pick(code: string, detail?: string) {
    if (this.multiple()) return this.toggleKey(code, detail ?? '');
    this.value.set(code);
    this.open.set(false);
    const keep =
      detail ??
      (isValidPosition(
        (code || null) as EnumPlayerPosition | null,
        (this.detail() || null) as EnumPlayerPositionDetail | null,
      )
        ? this.detail()
        : '');
    this.detail.set(keep);
    this.picked.emit({ role: code, detail: keep });
  }

  /** The chosen direction is clicked again: the choice is cleared (the direction is optional). */
  protected pickDetail(role: string, code: string) {
    if (this.multiple()) return this.toggleKey(role, code);
    const next = this.detail() === code ? '' : code;
    this.detail.set(next);
    this.picked.emit({ role: this.value(), detail: next });
  }

  protected onKey(e: KeyboardEvent) {
    if (!this.open()) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        this.show();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'Home':
      case 'End':
        e.preventDefault();
        this.active.update(i => moveCursor(this.grid, i, e.key));
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        this.pickCell(this.grid[this.active()]);
        break;
      case 'Escape':
      case 'Tab':
        this.open.set(false);
        break;
    }
  }

  private show() {
    const at = this.grid.findIndex(c => this.isChosen(c));
    this.active.set(Math.max(at, 0));
    this.open.set(true);
  }
}
