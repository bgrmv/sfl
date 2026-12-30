import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { STAFF_NOTE_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The note of the staff (S10.103): in place on the game step, and on the steps 2 to 5 a menu
 * of the toolbar (S10.124), so the writer keeps the source at hand while filling the teams,
 * the statistics and the order. Never published.
 */
@Component({
  selector: 'sfl-wizard-story',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
    }
    textarea.in-menu {
      min-height: 10em;
      resize: vertical;
    }
    .k-hint {
      margin: 0;
    }
  `,
  template: `
    <label
      [for]="boxId()"
      [class.k-visually-hidden]="inMenu()"
    >
      Note for the staff (optional)
    </label>
    <textarea
      class="k-input"
      [class.in-menu]="inMenu()"
      [attr.maxlength]="max"
      [id]="boxId()"
      [rows]="inMenu() ? 8 : 5"
      [value]="w.game().staffNote ?? ''"
      [disabled]="w.additionsLocked()"
      (input)="typed.set($any($event.target).value.length)"
      (change)="
        typed.set(null); w.setText('staffNote', $any($event.target).value)
      "
    ></textarea>
    <span class="k-hint">
      {{ length() }} / {{ max }}. The game in words as it was written down on
      the pitch: the teams, the goals by halves. Not published, only the staff
      sees it.
    </span>
    @if (inMenu() && w.canFloatNote()) {
      <button
        sflBtn
        size="sm"
        variant="ghost"
        type="button"
        (click)="w.floatNote()"
      >
        Keep it beside every page
      </button>
    }
  `,
})
export class WizardStoryComponent {
  protected readonly w = inject(WizardState);
  protected readonly max = STAFF_NOTE_MAX;
  /** On the steps 2 to 5: the menu of the toolbar. */
  readonly inMenu = input(false);
  protected readonly boxId = computed(() =>
    this.inMenu() ? 'wz-note-menu' : 'wz-note',
  );
  /** The length while typing, before the text reaches the store on change. */
  protected readonly typed = signal<number | null>(null);
  protected readonly length = computed(
    () => this.typed() ?? (this.w.game().staffNote ?? '').length,
  );
}
