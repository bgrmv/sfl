import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { opLabel } from '@shared/lib/table-query';
import type {
  SelectFilter,
  SelectFilterChoice,
  SelectFilterState,
} from './select-options';

const OFF: SelectFilterChoice = { on: false, op: 'is' };

/**
 * Filter chips `Active | is`, `Recent captain | is not` (S10.83, board `SmartSelect`): the name
 * turns the chip on and off, the word beside it switches between "is" and "is not" and turns the
 * chip on. The short form of `sfl-filter-bar` for a list with yes/no filters.
 */
@Component({
  selector: 'sfl-filter-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-label]': 'label() || t().table.ready' },
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      display: inline-flex;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius-pill);
    }
    .chip.on {
      border-color: var(--sfl-accent);
    }
    button {
      min-height: 32px;
      padding: 0 10px;
      border: 0;
      background: transparent;
      color: var(--sfl-muted);
      font: 500 var(--sfl-fs-xs) var(--sfl-font-body);
      white-space: nowrap;
      cursor: pointer;
    }
    button:first-child {
      border-right: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius-pill) 0 0 var(--sfl-radius-pill);
    }
    button:last-child {
      border-radius: 0 var(--sfl-radius-pill) var(--sfl-radius-pill) 0;
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 1px;
    }
    .on button {
      color: var(--sfl-text);
    }
    .on button:first-child {
      color: var(--sfl-accent);
      font-weight: 700;
    }
    @media (pointer: coarse) {
      button {
        min-height: var(--sfl-target);
      }
    }
  `,
  template: `
    @for (c of chips(); track c.key) {
      <span
        class="chip"
        [class.on]="c.on"
      >
        <button
          type="button"
          [attr.aria-pressed]="c.on"
          (click)="set(c.key, { on: !c.on, op: c.op })"
        >
          {{ c.label }}
        </button>
        <button
          type="button"
          [attr.aria-label]="t().select.turn(c.label, c.word)"
          (click)="set(c.key, { on: true, op: c.op === 'is' ? 'isNot' : 'is' })"
        >
          {{ c.word }}
        </button>
      </span>
    }
  `,
})
export class FilterChipsComponent {
  readonly filters = input.required<readonly SelectFilter[]>();
  readonly state = model<SelectFilterState>({});
  /** Empty: "Filters" in the language of the page. */
  readonly label = input('');
  protected readonly t = KIT_TEXTS;

  protected readonly chips = computed(() =>
    this.filters().map(f => {
      const choice = this.state()[f.key] ?? OFF;
      return { ...f, ...choice, word: opLabel(choice.op) };
    }),
  );

  protected set(key: string, choice: SelectFilterChoice) {
    this.state.update(s => ({ ...s, [key]: choice }));
  }
}
