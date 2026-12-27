import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { monthName } from '../../lib/dates';
import { KIT_TEXTS } from '@shared/i18n/kit';

interface Parts {
  day: string;
  month: string;
  year: string;
}

/** Empty parts are no date; a part that is missing leaves a text that is not a date. */
function isoOf({ day, month, year }: Parts): string {
  if (!day && !month && !year) return '';
  return [year, month, day && day.padStart(2, '0')].join('-');
}

function partsOf(iso: string): Parts {
  const [year = '', month = '', day = ''] = iso.split('-');
  return { day: day.replace(/^0/, ''), month, year };
}

/**
 * A known date typed in three parts, the month by its name (S10.175): the date field of the browser
 * shows the month in digits, in the order of its own language. The value is `YYYY-MM-DD`; the owner
 * of the field checks it, a part that is missing gives a text that is not a date.
 */
@Component({
  selector: 'sfl-date-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DateInputComponent),
      multi: true,
    },
  ],
  styles: `
    .parts {
      display: grid;
      grid-template-columns: 64px minmax(0, 1fr) 80px;
      gap: 8px;
      max-width: 340px;
    }
  `,
  template: `
    <div
      class="parts"
      role="group"
      [attr.aria-label]="label()"
      [attr.aria-describedby]="describedBy()"
      (focusout)="leave($event)"
    >
      <input
        class="k-input"
        inputmode="numeric"
        maxlength="2"
        autocomplete="off"
        [placeholder]="t().date.day"
        [attr.aria-label]="t().date.day"
        [id]="inputId()"
        [value]="parts().day"
        [disabled]="disabled()"
        [attr.aria-invalid]="invalid()"
        (input)="set({ day: $any($event.target).value })"
      />
      <select
        class="k-select"
        [attr.aria-label]="t().date.month"
        [id]="inputId() + '-month'"
        [disabled]="disabled()"
        [attr.aria-invalid]="invalid()"
        (change)="set({ month: $any($event.target).value })"
      >
        <option
          value=""
          [selected]="!parts().month"
        >
          {{ t().date.month }}
        </option>
        @for (m of months(); track m.value) {
          <option
            [value]="m.value"
            [selected]="m.value === parts().month"
          >
            {{ m.name }}
          </option>
        }
      </select>
      <input
        class="k-input"
        inputmode="numeric"
        maxlength="4"
        autocomplete="off"
        [placeholder]="t().date.year"
        [attr.aria-label]="t().date.year"
        [id]="inputId() + '-year'"
        [value]="parts().year"
        [disabled]="disabled()"
        [attr.aria-invalid]="invalid()"
        (input)="set({ year: $any($event.target).value })"
      />
    </div>
  `,
})
export class DateInputComponent implements ControlValueAccessor {
  /** The id of the first part, for the `for` of the label. */
  readonly inputId = input.required<string>();
  readonly label = input.required<string>();
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);
  readonly value = model('');
  /** A changed value, once the focus leaves the three parts. */
  readonly committed = output<string>();

  protected readonly t = KIT_TEXTS;
  protected readonly months = computed(() =>
    Array.from({ length: 12 }, (_, i) => ({
      value: String(i + 1).padStart(2, '0'),
      name: monthName(i),
    })),
  );
  protected readonly disabled = signal(false);
  /** As typed: "05" stays "05" while its own value comes back. */
  protected readonly parts = linkedSignal<string, Parts>({
    source: this.value,
    computation: (iso, before) =>
      before && isoOf(before.value) === iso ? before.value : partsOf(iso),
  });
  private changed = false;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  protected set(part: Partial<Parts>) {
    const [key, typed] = Object.entries(part)[0];
    this.parts.update(p => ({ ...p, [key]: typed.trim() }));
    this.value.set(isoOf(this.parts()));
    this.changed = true;
    this.onChange(this.value());
  }

  protected leave(event: FocusEvent) {
    const group = event.currentTarget as HTMLElement;
    if (group.contains(event.relatedTarget as Node | null)) return;
    this.onTouched();
    if (!this.changed) return;
    this.changed = false;
    this.committed.emit(this.value());
  }

  writeValue(value: string | null) {
    this.value.set(value ?? '');
  }
  registerOnChange(fn: (value: string) => void) {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
  }
}
