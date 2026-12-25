import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';

export interface ConfirmDialogData {
  title: string;
  text: string;
  /** The button that does the thing: "Anonymize", not "OK". */
  confirmLabel: string;
  /** The other button, when it is a choice and not a cancel: "Stay and look". */
  cancelLabel?: string;
  /** Asks why as well (S8.21): the action waits for 3 characters, the dialog closes with the text. */
  reason?: {
    label: string;
    /** The action does not wait; without words the dialog closes with an empty text. */
    optional?: boolean;
    /** The longest text, 500 by default. */
    max?: number;
  };
}

/**
 * Asks before something that cannot be undone; closes with `true` on confirm
 * (with the reason, when one is asked), `false` otherwise.
 */
@Component({
  selector: 'sfl-confirm-dialog',
  imports: [
    MatButtonModule,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p>{{ data.text }}</p>
      @if (data.reason) {
        <div class="k-field">
          <label for="confirm-reason">{{ data.reason.label }}</label>
          <textarea
            id="confirm-reason"
            class="k-input"
            rows="3"
            [attr.maxlength]="data.reason.max ?? 500"
            [value]="reason()"
            (input)="reason.set($any($event.target).value)"
          ></textarea>
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        mat-button
        type="button"
        [mat-dialog-close]="false"
        cdkFocusInitial
      >
        {{ data.cancelLabel ?? 'Cancel' }}
      </button>
      <button
        mat-flat-button
        type="button"
        [disabled]="!ready()"
        [mat-dialog-close]="data.reason ? reason().trim() : true"
      >
        {{ data.confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialogComponent {
  protected readonly data: ConfirmDialogData = inject(MAT_DIALOG_DATA);
  protected readonly reason = signal('');
  protected readonly ready = computed(
    () =>
      !this.data.reason ||
      this.data.reason.optional ||
      this.reason().trim().length >= 3,
  );
}
