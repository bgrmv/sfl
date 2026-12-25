import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import type { TodoTarget } from '@sfl/domain';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardTodos } from '../../model/wizard-todos';
import { WizardState } from '../../model/wizard.state';

/**
 * The flag of a player or of a goal (S10.100): filled while "To check" has open items about it;
 * a press opens the menu at the first of them, or asks about it when there are none.
 */
@Component({
  selector: 'sfl-wizard-todo-flag',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    .flag {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 28px;
      height: 28px;
      box-sizing: border-box;
      border-radius: var(--sfl-radius);
      color: var(--sfl-muted);
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .flag:hover {
      background: var(--sfl-chip);
      color: var(--sfl-text);
    }
    .flag.open {
      background: var(--sfl-note);
      color: var(--sfl-on-note);
    }
    .flag:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
  `,
  // Not a <button>: the steps are in a <fieldset> that is disabled for who only checks the game,
  // and he is the one who asks
  template: `
    @if (on()) {
      <span
        class="flag"
        role="button"
        tabindex="0"
        [class.open]="count()"
        [attr.data-todo-flag]="key()"
        [attr.aria-label]="label()"
        [attr.title]="label()"
        (click)="show()"
        (keydown.enter)="show()"
        (keydown.space)="$event.preventDefault(); show()"
      >
        <sfl-icon
          name="flag"
          [size]="16"
        />
        @if (count() > 1) {
          <span aria-hidden="true">{{ count() }}</span>
        }
      </span>
    }
  `,
})
export class WizardTodoFlagComponent {
  private readonly w = inject(WizardState);
  private readonly t = inject(WizardTodos);
  private readonly features = inject(FeatureService);
  protected readonly on = computed(() => this.features.isOn('FF_ADMIN_TODO'));

  readonly playerId = input<string>();
  /** The number of the goal in the order. */
  readonly goal = input<number>();
  /** As the people call it: "Kaspars", "goal 2". */
  readonly name = input.required<string>();

  private readonly target = computed((): TodoTarget => {
    const goal = this.goal();
    return goal === undefined ? { playerId: this.playerId() ?? '' } : { goal };
  });
  protected readonly key = computed(() => {
    const goal = this.goal();
    return goal === undefined ? this.playerId() : `goal-${goal}`;
  });
  protected readonly count = computed(() => this.t.about(this.target()).length);
  protected readonly label = computed(() => {
    const n = this.count();
    return n
      ? `${n} open item${n === 1 ? '' : 's'} about ${this.name()}: show in To check`
      : `Ask about ${this.name()}`;
  });

  protected show() {
    this.t.show(this.target(), this.name(), this.w.step());
  }
}
