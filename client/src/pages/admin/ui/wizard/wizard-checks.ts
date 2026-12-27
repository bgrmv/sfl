import {
  ChangeDetectionStrategy,
  Component,
  inject,
  output,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * What the game needs before it is published (S10.146), the section Required of "To check"
 * (S10.157): a broken rule, an item still empty, done; the optional items in grey. Nobody ticks
 * them: they close when the game is filled. A click on an item opens its step.
 */
@Component({
  selector: 'sfl-wizard-checks',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      position: relative;
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: var(--sfl-target);
      padding: 6px 0;
      border-top: 1px solid var(--sfl-border);
    }
    /* The whole row is the button */
    li button::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    li:first-child {
      border-top: 0;
    }
    .mark {
      flex: none;
      display: inline-grid;
      place-content: center;
      width: 24px;
      height: 24px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-chip);
      color: var(--sfl-muted);
    }
    [data-state='ok'] .mark {
      background: var(--sfl-pos);
      color: var(--sfl-on-accent);
    }
    [data-state='pending'] .mark {
      background: color-mix(in srgb, var(--sfl-note) 22%, transparent);
      color: var(--sfl-note);
    }
    [data-state='error'] .mark {
      background: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    [data-optional] .mark {
      background: var(--sfl-chip);
      color: var(--sfl-muted);
    }
    .what {
      flex: 1 1 auto;
      min-width: 0;
      font-size: var(--sfl-fs-sm);
    }
    .what small {
      display: block;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    [data-optional] .what > span {
      color: var(--sfl-muted);
    }
  `,
  template: `
    <ul aria-label="Required to publish">
      @for (c of w.checks(); track c.id) {
        <li
          [attr.data-publish-check]="c.id"
          [attr.data-state]="c.state"
          [attr.data-optional]="c.optional ? '' : null"
        >
          <span
            class="mark"
            aria-hidden="true"
          >
            <sfl-icon
              [name]="icon(c.state, c.optional)"
              [size]="14"
            />
          </span>
          <span class="what">
            <span>{{ c.text }}</span>
            <span class="k-visually-hidden">
              , {{ c.optional ? 'optional' : words[c.state] }}
            </span>
            <small>
              <sfl-people-text
                [text]="c.hint"
                [people]="w.named()"
              />
            </small>
          </span>
          @if (c.state !== 'ok' && c.step !== null) {
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              [attr.aria-label]="(c.optional ? 'Add: ' : 'Fix: ') + c.text"
              (click)="fix(c.step)"
            >
              {{ c.optional ? 'Add' : 'Fix' }}
            </button>
          }
        </li>
      }
    </ul>
  `,
})
export class WizardChecksComponent {
  protected readonly w = inject(WizardState);
  /** A Fix was pressed: the toolbar closes the panel. */
  readonly fixed = output<void>();
  protected readonly words = {
    ok: 'done',
    pending: 'not filled yet',
    error: 'a problem',
  } as const;

  protected icon(state: 'ok' | 'pending' | 'error', optional: boolean) {
    if (optional) return state === 'ok' ? 'check' : 'info';
    return state === 'ok' ? 'check' : state === 'error' ? 'warn' : 'hourglass';
  }

  protected fix(step: number) {
    this.w.openStep(step);
    this.fixed.emit();
  }
}
