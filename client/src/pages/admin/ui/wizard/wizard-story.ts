import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { REVIEW_NOTE_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardFloatComponent } from './wizard-float';

/**
 * The review of the round (S10.98): in place on the game step, and on the steps 2 to 5 a panel
 * floating over the page (`sfl-wizard-float`), so the writer keeps the source at hand while
 * filling the teams, the statistics and the order. It lives in the frame of the wizard, not in a
 * step, so the place and the size stay while the steps 2 to 5 change.
 */
@Component({
  selector: 'sfl-wizard-story',
  imports: [NgTemplateOutlet, WizardFloatComponent, ...KIT],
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
    sfl-wizard-float textarea {
      flex: 1 1 auto;
      min-height: 0;
      resize: none;
    }
    .k-hint {
      margin: 0;
    }
  `,
  template: `
    @if (floating()) {
      <sfl-wizard-float
        name="story panel"
        foldName="review panel"
        label="Review of the round"
        title="Review of the round · the source while you fill the steps"
        foldedKey="sfl.wizard.reviewFolded"
        [labelFor]="boxId()"
      >
        <ng-container *ngTemplateOutlet="box" />
      </sfl-wizard-float>
    } @else {
      <label [for]="boxId()">
        Review on sport.kornatovsky.lv: the whole text (optional)
      </label>
      <ng-container *ngTemplateOutlet="box" />
    }
    <ng-template #box>
      <textarea
        class="k-input"
        [attr.maxlength]="max"
        [id]="boxId()"
        [rows]="floating() ? 4 : 3"
        [value]="w.game().kornatovskyNote"
        [disabled]="w.locked()"
        (input)="typed.set($any($event.target).value.length)"
        (change)="
          typed.set(null);
          w.setText('kornatovskyNote', $any($event.target).value)
        "
      ></textarea>
      <span class="k-hint">
        {{ length() }} / {{ max }}. Paste the page as it is; public with the
        game.
      </span>
    </ng-template>
  `,
})
export class WizardStoryComponent {
  protected readonly w = inject(WizardState);
  protected readonly max = REVIEW_NOTE_MAX;
  /** On the steps 2 to 5: the panel over the page. */
  readonly floating = input(false);
  protected readonly boxId = computed(() =>
    this.floating() ? 'wz-story-float' : 'wz-review',
  );
  /** The length while typing, before the text reaches the store on change. */
  protected readonly typed = signal<number | null>(null);
  protected readonly length = computed(
    () => this.typed() ?? this.w.game().kornatovskyNote.length,
  );
}
