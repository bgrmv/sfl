import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { FilterChipsComponent } from './filter-chips';
import { IconComponent } from './icon';
import { PersonNameComponent } from './person-name';
import { AvatarComponent, ButtonDirective } from './primitives';
import { StatChipsComponent } from './stat-chips';
import {
  filterByTraits,
  filterOptions,
  groupOptions,
  nextEnabled,
  type SelectFilter,
  type SelectFilterState,
  type SelectOption,
} from './select-options';

let seq = 0;

/**
 * One select for the game wizard: search, groups, avatar, icon, small meta text, disabled options
 * with a reason, one value or several (`multiple`), filter chips "is / is not" (S10.83). ARIA
 * combobox with a listbox (APG, editable with list autocomplete): the focus stays in the input,
 * the cursor is `aria-activedescendant`; Tab goes on to the chips. Board: `SmartSelect`.
 */
@Component({
  selector: 'sfl-select',
  imports: [
    AvatarComponent,
    ButtonDirective,
    FilterChipsComponent,
    IconComponent,
    PersonNameComponent,
    StatChipsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocClick($event)',
    '(focusout)': 'onFocusOut($event)',
  },
  styles: `
    :host {
      display: block;
    }
    .box {
      position: relative;
    }
    .field {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
    }
    .field:focus-within {
      border-color: var(--sfl-accent);
    }
    .field.bad {
      border: 2px solid var(--sfl-neg);
    }
    input {
      flex: 1 1 auto;
      min-width: 0;
      height: 100%;
      padding: 8px 0;
      border: 0;
      background: transparent;
      color: var(--sfl-text);
      font: inherit;
      outline: none;
    }
    .value {
      position: relative;
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
    }
    input.covered {
      color: transparent;
    }
    .cover {
      position: absolute;
      inset: 0;
      display: block;
      align-self: center;
      height: fit-content;
      margin: auto 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: text;
    }
    input::placeholder {
      color: var(--sfl-muted);
    }
    .clear {
      border: 0;
      background: transparent;
      color: var(--sfl-muted);
      cursor: pointer;
      font-size: 18px;
      min-width: 28px;
      min-height: 28px;
    }
    .caret {
      flex: none;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
      pointer-events: none;
    }
    .pop {
      scroll-margin: 12px 0 96px;
      position: absolute;
      z-index: 20;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
    }
    sfl-filter-chips {
      padding: 8px 10px;
      border-bottom: 1px solid var(--sfl-border);
    }
    .list {
      max-height: min(340px, 45dvh);
      overflow: auto;
      overscroll-behavior: contain;
    }
    .head {
      display: flex;
      justify-content: space-between;
      padding: 10px 12px 4px;
      font-size: var(--sfl-fs-label);
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .n {
      font-variant-numeric: tabular-nums;
    }
    .opt {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border-left: 3px solid transparent;
      cursor: pointer;
    }
    .opt.active {
      background: var(--sfl-surface-2);
      border-left-color: var(--sfl-accent);
    }
    @media (hover: hover) {
      .opt:hover:not([aria-disabled='true']) {
        background: var(--sfl-surface-2);
      }
    }
    .tick {
      flex: none;
      color: var(--sfl-accent);
    }
    .opt[aria-disabled='true'] {
      cursor: not-allowed;
      color: var(--sfl-muted);
    }
    .opt.with-stats {
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .text {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .label {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }
    .meta {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    @media (max-width: 480px) {
      /* The field stays in sight between the sticky head of the wizard and its bar */
      .list {
        max-height: 25dvh;
      }
      .meta {
        max-width: 45%;
        white-space: normal;
        text-align: right;
      }
    }
    .empty {
      display: block;
      padding: 18px 12px;
      color: var(--sfl-muted);
    }
    .chosen {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }
    .err {
      display: block;
      margin-top: 4px;
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-xs);
    }
  `,
  template: `
    <div class="box">
      <div
        class="field"
        [class.bad]="error()"
      >
        @if (chosen(); as c) {
          @if (c.avatar && !open()) {
            <sfl-avatar
              [text]="c.avatar"
              [src]="c.photo ?? null"
              [size]="28"
            />
          }
        }
        <span class="value">
          <input
            #field
            [class.covered]="covered()"
            type="text"
            role="combobox"
            autocomplete="off"
            [attr.aria-label]="label()"
            [attr.aria-expanded]="open()"
            aria-haspopup="listbox"
            aria-autocomplete="list"
            [attr.aria-controls]="uid + '-list'"
            [attr.aria-activedescendant]="
              open() && cursor() >= 0 ? uid + '-' + cursor() : null
            "
            [attr.aria-invalid]="error() ? 'true' : null"
            [attr.aria-describedby]="error() ? uid + '-err' : null"
            [placeholder]="hint()"
            [disabled]="disabled()"
            [value]="text()"
            (focus)="onFocus()"
            (click)="show()"
            (input)="onInput($event)"
            (keydown)="onKey($event)"
          />
          @if (covered()) {
            <!-- The same text over the field: an input cannot hold the hint at a name -->
            <span
              class="cover"
              aria-hidden="true"
              data-press
              (click)="focusField(); show()"
            >
              <sfl-person-name
                [of]="chosen()!.person"
                [text]="chosen()!.label"
              />
            </span>
          }
        </span>
        @if (clearable() && filled() && !disabled()) {
          <button
            type="button"
            class="clear"
            [attr.aria-label]="t().select.clear(label())"
            (click)="clear()"
          >
            ×
          </button>
        }
        <span
          class="caret"
          aria-hidden="true"
        >
          ▾
        </span>
      </div>
      @if (open()) {
        <!-- A press inside leaves the focus in the field, so the search goes on -->
        <div
          #pop
          class="pop"
          (mousedown)="$event.preventDefault()"
        >
          @if (filters().length) {
            <sfl-filter-chips
              [filters]="filters()"
              [state]="filterState()"
              [label]="t().select.filtersOf(label())"
              (stateChange)="onFilters($event)"
              (keydown.escape)="closeToField($event)"
            />
          }
          <div
            class="list"
            role="listbox"
            tabindex="-1"
            [id]="uid + '-list'"
            [attr.aria-label]="label()"
            [attr.aria-multiselectable]="multiple() ? 'true' : null"
          >
            @for (g of rows(); track g.title; let n = $index) {
              <div
                role="group"
                [attr.aria-labelledby]="g.title ? uid + '-group-' + n : null"
              >
                @if (g.title) {
                  <div
                    class="head"
                    aria-hidden="true"
                  >
                    <span
                      class="group"
                      [id]="uid + '-group-' + n"
                    >
                      {{ g.title }}
                    </span>
                    <span class="n">{{ g.items.length }}</span>
                  </div>
                }
                @for (r of g.items; track r.o.id) {
                  <div
                    class="opt"
                    role="option"
                    [class.with-stats]="!!r.o.stats?.length"
                    tabindex="-1"
                    [id]="uid + '-' + r.i"
                    [class.active]="r.i === cursor()"
                    [attr.aria-selected]="picked().has(r.o.id)"
                    [attr.aria-disabled]="r.o.disabled ? 'true' : null"
                    (click)="pick(r.o)"
                    (keydown.enter)="pick(r.o)"
                  >
                    @if (r.o.avatar) {
                      <sfl-avatar
                        [text]="r.o.avatar"
                        [src]="r.o.photo ?? null"
                        [size]="28"
                      />
                    } @else if (r.o.icon) {
                      <sfl-icon
                        [name]="r.o.icon"
                        [size]="20"
                      />
                    }
                    @if (r.o.stats?.length) {
                      <span class="text">
                        <span class="label">
                          <sfl-person-name
                            [of]="r.o.person"
                            [text]="r.o.label"
                          />
                        </span>
                        <sfl-stat-chips [stats]="r.o.stats!" />
                      </span>
                    } @else {
                      <span class="label">
                        <sfl-person-name
                          [of]="r.o.person"
                          [text]="r.o.label"
                        />
                      </span>
                    }
                    @if (r.o.disabled) {
                      <span class="meta">{{ r.o.disabled }}</span>
                    } @else if (r.o.meta) {
                      <span class="meta">{{ r.o.meta }}</span>
                    }
                    @if (picked().has(r.o.id)) {
                      <sfl-icon
                        class="tick"
                        name="check"
                        [size]="18"
                      />
                    }
                  </div>
                }
              </div>
            }
          </div>
          @if (!flat().length) {
            <span
              class="empty"
              aria-hidden="true"
            >
              {{ status() }}
            </span>
          }
        </div>
      }
      <span
        class="k-visually-hidden"
        role="status"
      >
        {{ status() }}
      </span>
    </div>
    @if (multiple() && chosenMany().length) {
      <ul
        class="chosen"
        [attr.aria-label]="t().select.chosen(label())"
      >
        @for (o of chosenMany(); track o.id) {
          <li>
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-label]="t().select.remove(o.label)"
              [disabled]="disabled()"
              (click)="remove(o.id)"
            >
              <sfl-person-name
                [of]="o.person"
                [text]="o.label"
              />
              &ngsp;×
            </button>
          </li>
        }
      </ul>
    }
    @if (error(); as e) {
      <span
        class="err"
        role="alert"
        [id]="uid + '-err'"
      >
        {{ e }}
      </span>
    }
  `,
})
export class SelectComponent {
  readonly options = input.required<readonly SelectOption[]>();
  /** Id of the chosen option, `null` when none. */
  readonly value = model<string | null>(null);
  /** Several options: `values` instead of `value`, the list stays open after a pick. */
  readonly multiple = input(false);
  /** Ids of the chosen options, in the order of the choice. */
  readonly values = model<readonly string[]>([]);
  /** Chips over the list, by the traits of the options. */
  readonly filters = input<readonly SelectFilter[]>([]);
  /** Which chips are on; lives as long as the select, not the open list. */
  readonly filterState = model<SelectFilterState>({});
  readonly label = input.required<string>();
  /** Empty: "Choose" in the language of the page. */
  readonly placeholder = input('');
  /** Why the list has nobody to offer at all, not because of the search (S10.213). */
  readonly emptyText = input('');
  readonly error = input('');
  readonly disabled = input(false);
  /** Off: a value is always needed, so there is no "Clear" (the kind of a goal, S10.85). */
  readonly clearable = input(true);

  protected readonly t = KIT_TEXTS;
  protected readonly uid = `sfl-select-${++seq}`;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  protected readonly cursor = signal(-1);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly field =
    viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly pop = viewChild<ElementRef<HTMLElement>>('pop');
  /** The focus is given back to the field: it must not open the list again. */
  private quiet = false;

  protected readonly picked = computed(
    () =>
      new Set(
        this.multiple()
          ? this.values()
          : this.value() === null
            ? []
            : [this.value()!],
      ),
  );
  /** The one chosen option, shown in the field. */
  protected readonly chosen = computed(() =>
    this.multiple()
      ? null
      : (this.options().find(o => o.id === this.value()) ?? null),
  );
  protected readonly chosenMany = computed(() => {
    const byId = new Map(this.options().map(o => [o.id, o]));
    return this.values().flatMap(id => byId.get(id) ?? []);
  });
  protected readonly filled = computed(() =>
    this.multiple() ? this.chosenMany().length > 0 : !!this.chosen(),
  );
  protected readonly hint = computed(() =>
    this.multiple() && this.filled()
      ? this.t().select.count(this.chosenMany().length)
      : this.placeholder() || this.t().select.choose,
  );
  private readonly groups = computed(() =>
    groupOptions(
      filterOptions(
        filterByTraits(this.options(), this.filters(), this.filterState()),
        this.query(),
      ),
    ),
  );
  protected readonly flat = computed(() => this.groups().flatMap(g => g.items));
  /** The groups with the place of every option in the whole list, for the cursor. */
  protected readonly rows = computed(() => {
    let i = 0;
    return this.groups().map(g => ({
      title: g.title,
      items: g.items.map(o => ({ o, i: i++ })),
    }));
  });
  protected readonly text = computed(() =>
    this.open() ? this.query() : (this.chosen()?.label ?? ''),
  );
  /** A chosen person at rest: his name lies over the field with its dotted line. */
  protected readonly covered = computed(
    () => !this.open() && !this.disabled() && !!this.chosen()?.person,
  );
  protected readonly status = computed(() => {
    if (!this.open()) return '';
    const n = this.flat().length;
    const words = this.t().select;
    if (n) return words.options(n);
    if (!this.options().length && this.emptyText()) return this.emptyText();
    return this.filters().length ? words.nothingFiltered : words.nothing;
  });

  constructor() {
    // The whole list on the screen when it opens, above a bar fixed at the bottom of the page
    afterRenderEffect(() => {
      this.pop()?.nativeElement.scrollIntoView?.({ block: 'nearest' });
    });
    // The list scrolls after the cursor: the focus stays in the field, the browser does not do it
    afterRenderEffect(() => {
      if (!this.open() || !this.flat().length) return;
      const row = this.host.nativeElement.querySelector(
        `#${this.uid}-${this.cursor()}`,
      );
      row?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  /**
   * What was typed and dealt with before the next render never reached the binding, so the
   * binding does not take it out of the field: a fast "an", Enter left "an" there.
   */
  private syncText() {
    this.field().nativeElement.value = this.text();
  }

  private close() {
    this.open.set(false);
    this.syncText();
  }

  protected onFocus() {
    if (!this.quiet) this.show();
  }

  protected show() {
    if (this.open() || this.disabled()) return;
    this.query.set('');
    this.cursorTo(this.multiple() ? null : this.value());
    this.open.set(true);
  }

  /** The cursor on this option, or on the first that can be chosen. */
  private cursorTo(id: string | null) {
    const at = this.flat().findIndex(o => o.id === id);
    this.cursor.set(at >= 0 ? at : nextEnabled(this.flat(), -1, 1));
  }

  protected focusField() {
    this.quiet = true;
    this.field().nativeElement.focus();
    this.quiet = false;
  }

  /** Escape: closes the list only, a dialog around the select stays. */
  protected closeToField(e: Event) {
    e.preventDefault();
    e.stopPropagation();
    this.close();
    this.focusField();
  }

  protected onFilters(state: SelectFilterState) {
    this.filterState.set(state);
    this.cursorTo(null);
  }

  protected onInput(e: Event) {
    this.query.set((e.target as HTMLInputElement).value);
    this.open.set(true);
    this.cursor.set(nextEnabled(this.flat(), -1, 1));
  }

  protected pick(o: SelectOption) {
    if (o.disabled) return;
    if (this.multiple()) {
      if (this.picked().has(o.id)) this.drop(o.id);
      else this.values.update(ids => [...ids, o.id]);
      this.query.set('');
      this.cursorTo(o.id);
      this.syncText();
      return;
    }
    this.value.set(o.id);
    this.close();
  }

  private drop(id: string) {
    this.values.update(ids => ids.filter(x => x !== id));
  }

  /** The button of the option goes away with it, so the focus moves to the field. */
  protected remove(id: string) {
    this.drop(id);
    this.focusField();
  }

  protected clear() {
    if (this.multiple()) this.values.set([]);
    else this.value.set(null);
    this.query.set('');
    this.syncText();
    this.focusField();
  }

  protected onFocusOut(e: FocusEvent) {
    const to = e.relatedTarget as Node | null;
    if (to && !this.host.nativeElement.contains(to)) this.close();
  }

  protected onDocClick(e: Event) {
    if (!this.host.nativeElement.contains(e.target as Node)) this.close();
  }

  protected onKey(e: KeyboardEvent) {
    if (!this.open()) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        this.show();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this.cursor.update(i => nextEnabled(this.flat(), i, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.cursor.update(i => nextEnabled(this.flat(), i, -1));
        break;
      case 'Enter': {
        e.preventDefault();
        const o = this.flat()[this.cursor()];
        if (o) this.pick(o);
        break;
      }
      case 'Escape':
        this.closeToField(e);
        break;
      case 'Tab':
        // With chips the focus goes on to them, the list closes when it leaves the select
        if (!this.filters().length) this.close();
        break;
    }
  }
}
