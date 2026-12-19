import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { PLAYER_NOTE_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import type { PlayerProfileFields } from '../model/player-profile';

type Field = keyof PlayerProfileFields;

/** Digits only, 1 to 999; empty is fine: the number on the shirt is optional. */
const SHIRT = [
  Validators.pattern(/^\d+$/),
  Validators.min(1),
  Validators.max(999),
];

/** `YYYY-MM-DD` from 1900 to today, or empty. */
function birthDay(control: AbstractControl<string>): ValidationErrors | null {
  const value = (control.value ?? '').trim();
  if (!value) return null;
  const day = new Date(`${value}T00:00:00.000Z`);
  const ok =
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(day.getTime()) &&
    day.toISOString().slice(0, 10) === value &&
    day.getTime() >= Date.UTC(1900, 0, 1) &&
    day.getTime() <= Date.now();
  return ok ? null : { birthDay: true };
}

/** Required and not only spaces, as the server checks it. */
const REQUIRED_TEXT = [
  Validators.required,
  Validators.pattern(/\S/),
  Validators.maxLength(60),
];

/** The message of the first error of a control, in the words of the screen. */
const MESSAGES: Record<Field, Record<string, string>> = {
  nickname: {
    required: 'The nickname is required',
    maxlength: 'Up to 60 characters',
  },
  number: {
    pattern: 'The number is from 1 to 999',
    min: 'The number is from 1 to 999',
    max: 'The number is from 1 to 999',
  },
  name: {
    required: 'The first name is required',
    maxlength: 'Up to 60 characters',
  },
  surname: {
    required: 'The last name is required',
    maxlength: 'Up to 60 characters',
  },
  birthDate: { birthDay: 'A date between 1900 and today' },
  note: { maxlength: `Up to ${PLAYER_NOTE_MAX} characters` },
};

/**
 * The fields of a footballer for the staff (S10.106): what belongs to the player (nickname,
 * number on the shirt, note) and what belongs to the person behind him (name, surname, birth
 * date), each with a label and a hint. Checked by the validators of Angular Forms (the
 * number on the shirt: digits only, 1 to 999); a message appears once its field is left,
 * and the button opens only when the form is right.
 * The server checks the same rules again (`@sfl/schemas`, the DTO of the players).
 */
@Component({
  selector: 'sfl-player-profile-form',
  imports: [ReactiveFormsModule, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pf-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
      gap: var(--sfl-gap-lg);
      align-items: start;
    }
    .pf-pair {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      gap: var(--sfl-gap);
    }
    .pf-error {
      color: var(--sfl-neg);
      font-size: var(--sfl-fs-sm);
    }
    .pf-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      margin-top: var(--sfl-gap-lg);
    }
  `,
  template: `
    <form
      novalidate
      [formGroup]="form"
      (submit)="$event.preventDefault(); send()"
    >
      <div class="pf-grid">
        <sfl-card title="Player">
          <div class="pf-pair">
            <div class="k-field">
              <label for="pf-nickname">Nickname</label>
              <input
                id="pf-nickname"
                class="k-input"
                autocomplete="off"
                aria-required="true"
                [attr.aria-invalid]="!!shown().nickname"
                [attr.aria-describedby]="'pf-nickname-hint'"
                formControlName="nickname"
              />
              <span
                id="pf-nickname-hint"
                class="k-hint"
              >
                @if (shown().nickname) {
                  <span class="pf-error">{{ shown().nickname }}</span>
                } @else {
                  Shown on the site. Required.
                }
              </span>
            </div>
            <div class="k-field">
              <label for="pf-number">Number on the shirt</label>
              <input
                id="pf-number"
                class="k-input"
                inputmode="numeric"
                autocomplete="off"
                [attr.aria-invalid]="!!shown().number"
                [attr.aria-describedby]="'pf-number-hint'"
                formControlName="number"
              />
              <span
                id="pf-number-hint"
                class="k-hint"
              >
                @if (shown().number) {
                  <span class="pf-error">{{ shown().number }}</span>
                } @else {
                  1 to 999, optional.
                }
              </span>
            </div>
          </div>
          <div class="k-field">
            <label for="pf-note">Note</label>
            <textarea
              id="pf-note"
              class="k-textarea"
              [attr.maxlength]="noteMax"
              [attr.aria-invalid]="!!shown().note"
              [attr.aria-describedby]="'pf-note-hint'"
              formControlName="note"
            ></textarea>
            <span
              id="pf-note-hint"
              class="k-hint"
            >
              @if (shown().note) {
                <span class="pf-error">{{ shown().note }}</span>
              } @else {
                For the staff only: tells namesakes apart, for example "the tall
                one, plays on the left".
              }
            </span>
          </div>
        </sfl-card>

        <sfl-card title="Person">
          <div class="k-field">
            <label for="pf-name">First name</label>
            <input
              id="pf-name"
              class="k-input"
              autocomplete="off"
              aria-required="true"
              [attr.aria-invalid]="!!shown().name"
              formControlName="name"
            />
            @if (shown().name) {
              <span class="pf-error">{{ shown().name }}</span>
            }
          </div>
          <div class="k-field">
            <label for="pf-surname">Last name</label>
            <input
              id="pf-surname"
              class="k-input"
              autocomplete="off"
              aria-required="true"
              [attr.aria-invalid]="!!shown().surname"
              formControlName="surname"
            />
            @if (shown().surname) {
              <span class="pf-error">{{ shown().surname }}</span>
            }
          </div>
          <div class="k-field">
            <label for="pf-birth">Date of birth</label>
            <input
              id="pf-birth"
              class="k-input"
              type="date"
              min="1900-01-01"
              [attr.max]="today"
              [attr.aria-invalid]="!!shown().birthDate"
              [attr.aria-describedby]="'pf-birth-hint'"
              formControlName="birthDate"
            />
            <span
              id="pf-birth-hint"
              class="k-hint"
            >
              @if (shown().birthDate) {
                <span class="pf-error">{{ shown().birthDate }}</span>
              } @else {
                Optional, if known.
              }
            </span>
          </div>
          <p class="k-hint">
            The name, the surname and the birth date belong to the person and
            are seen only by the staff.
          </p>
        </sfl-card>
      </div>

      <div class="pf-actions">
        <button
          sflBtn
          type="submit"
          [disabled]="busy() || !valid()"
        >
          {{ busy() ? 'Saving…' : submitLabel() }}
        </button>
        <ng-content />
      </div>
    </form>
  `,
})
export class PlayerProfileFormComponent {
  readonly value = input.required<PlayerProfileFields>();
  readonly submitLabel = input('Save');
  readonly busy = input(false);
  readonly saved = output<PlayerProfileFields>();

  protected readonly noteMax = PLAYER_NOTE_MAX;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly form = new FormGroup({
    nickname: new FormControl('', {
      nonNullable: true,
      validators: [...REQUIRED_TEXT],
    }),
    number: new FormControl('', { nonNullable: true, validators: SHIRT }),
    name: new FormControl('', { nonNullable: true, validators: REQUIRED_TEXT }),
    surname: new FormControl('', {
      nonNullable: true,
      validators: REQUIRED_TEXT,
    }),
    birthDate: new FormControl('', {
      nonNullable: true,
      validators: [birthDay],
    }),
    note: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(PLAYER_NOTE_MAX)],
    }),
  });
  private readonly sent = signal(false);
  /** Every change of a field, its status or its touch: the template follows the form. */
  private readonly events = toSignal(this.form.events);
  /** Send opens once the required fields are filled and every field is right. */
  protected readonly valid = computed(() => {
    this.events();
    return this.form.valid;
  });

  constructor() {
    // A saved player fills the fields again, a new one starts empty
    effect(() => {
      this.form.reset({ ...this.value() });
      this.sent.set(false);
    });
  }

  /** The message of a field appears once it is left (or the form sent), not while typing. */
  protected shown(): Partial<Record<Field, string>> {
    this.events();
    const out: Partial<Record<Field, string>> = {};
    for (const field of Object.keys(MESSAGES) as Field[]) {
      const control = this.form.controls[field];
      const errors = control.errors;
      if (!errors || !(control.touched || this.sent())) continue;
      const key = Object.keys(errors)[0];
      // A nickname of spaces fails the pattern: it is as good as none
      out[field] =
        MESSAGES[field][key] ??
        (key === 'pattern' ? MESSAGES[field]['required'] : '');
    }
    return out;
  }

  protected send() {
    this.sent.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saved.emit(this.form.getRawValue());
  }
}
