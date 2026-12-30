import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FAN_NAME_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * Invites people who are not in the league to a friendly game (S10.229): somebody of the site, or a
 * new person written down here once. Then he stands among the players of the captains and the draft.
 */
@Component({
  selector: 'sfl-wizard-invite',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--sfl-gap);
      max-width: 560px;
    }
    sfl-select {
      width: 100%;
    }
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--sfl-gap);
    }
    form .k-field {
      flex: 1 1 140px;
    }
    .k-hint {
      margin: 0;
    }
  `,
  template: `
    <span
      class="k-label"
      aria-hidden="true"
    >
      Invite a player
    </span>
    <!-- Made again after each choice: the field is empty for the next person -->
    @for (k of [picks()]; track k) {
      <sfl-select
        label="Invite a player"
        placeholder="Not in the league: find a person"
        [options]="w.inviteOptions()"
        [value]="null"
        [disabled]="w.locked()"
        (valueChange)="add($event)"
      />
    }
    @if (!open()) {
      <button
        sflBtn
        variant="ghost"
        size="sm"
        type="button"
        data-new-invited
        [disabled]="w.locked()"
        (click)="open.set(true)"
      >
        + New person
      </button>
    } @else {
      <form
        aria-label="A new invited player"
        (submit)="$event.preventDefault(); create()"
      >
        <div class="k-field">
          <label for="wz-invited-name">First name</label>
          <input
            id="wz-invited-name"
            class="k-input"
            autocomplete="off"
            [attr.maxlength]="nameMax"
            [value]="name()"
            [disabled]="w.locked() || saving()"
            (input)="name.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="wz-invited-surname">Surname</label>
          <input
            id="wz-invited-surname"
            class="k-input"
            autocomplete="off"
            [attr.maxlength]="nameMax"
            [value]="surname()"
            [disabled]="w.locked() || saving()"
            (input)="surname.set($any($event.target).value)"
          />
        </div>
        <button
          sflBtn
          variant="secondary"
          type="submit"
          [disabled]="!ready() || w.locked() || saving()"
        >
          Invite
        </button>
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="close()"
        >
          Cancel
        </button>
      </form>
    }
    <p class="k-hint">
      For people from other stations and friends of the league. Written down
      once, found here next year. No page, no statistics of the league.
    </p>
  `,
})
export class WizardInviteComponent {
  protected readonly w = inject(WizardState);
  protected readonly nameMax = FAN_NAME_MAX;
  /** Grows with each choice: the search field is made again, empty. */
  protected readonly picks = signal(0);
  protected readonly open = signal(false);
  protected readonly name = signal('');
  protected readonly surname = signal('');
  protected readonly saving = signal(false);
  protected readonly ready = computed(
    () => !!this.name().trim() && !!this.surname().trim(),
  );

  constructor() {
    this.w.loadFanOptions();
  }

  protected add(option: string | null) {
    this.w.invite(option);
    this.picks.update(n => n + 1);
  }

  protected close() {
    this.open.set(false);
    this.name.set('');
    this.surname.set('');
  }

  protected create() {
    if (!this.ready() || this.saving()) return;
    this.saving.set(true);
    this.w.createInvited(
      { name: this.name().trim(), surname: this.surname().trim() },
      ok => {
        this.saving.set(false);
        if (ok) this.close();
      },
    );
  }
}
