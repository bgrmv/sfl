import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The marks of the rules (docs/specs/halves.md, «Как считается сейчас в коде»). */
export type RuleMarkKind = 'question' | 'warning' | 'note';

export const RULE_MARKS: Record<RuleMarkKind, { label: string; hint: string }> =
  {
    question: {
      label: '????!!!!!',
      hint: 'Waits for a decision of the owner: the rule is not settled yet.',
    },
    warning: {
      label: 'WARNING',
      hint: 'The code counts it differently from the rule or loses data.',
    },
    note: {
      label: 'NOTE',
      hint: 'A known detail of the count, not an error.',
    },
  };

/**
 * The badge of an unsettled or doubtful rule: `????!!!!!` (a decision of the
 * owner), `WARNING` (the code differs from the rule), `NOTE` (a known detail).
 * Shape and icon differ, not only the colour.
 */
@Component({
  selector: 'sfl-rule-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'kind()',
    '[attr.title]': 'marks[kind()].hint',
  },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 8px;
      border-radius: var(--sfl-radius);
      border: 1px solid var(--sfl-border);
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      letter-spacing: 0.06em;
      white-space: nowrap;
      cursor: help;
    }
    :host(.question) {
      background: var(--sfl-neg);
      border-color: var(--sfl-neg);
      color: var(--sfl-on-neg);
    }
    :host(.warning) {
      border: 2px solid var(--sfl-accent);
      color: var(--sfl-accent);
    }
    :host(.note) {
      background: var(--sfl-chip);
      border-style: dashed;
    }
    svg {
      flex: none;
    }
  `,
  template: `
    @switch (kind()) {
      @case ('question') {
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
        >
          <path d="M5 9a3.5 3.5 0 1 1 5 3c-1 .6-1.5 1.3-1.5 2.5M8.5 19h.01" />
          <path d="M17 5v10M17 19h.01" />
        </svg>
      }
      @case ('warning') {
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 3l10 18H2z" />
          <path d="M12 10v5M12 18h.01" />
        </svg>
      }
      @default {
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
          />
          <path d="M12 11v6M12 7h.01" />
        </svg>
      }
    }
    {{ marks[kind()].label }}
    <span class="k-visually-hidden">: {{ marks[kind()].hint }}</span>
  `,
})
export class RuleMarkComponent {
  readonly kind = input.required<RuleMarkKind>();
  protected readonly marks = RULE_MARKS;
}

/** A plate under a rule or a number: the mark, the code of the issue (M-04) and the text. */
@Component({
  selector: 'sfl-rule-note',
  imports: [RuleMarkComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'note', '[class]': 'kind()' },
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 10px;
      padding: 10px 12px;
      border-radius: var(--sfl-radius);
      border: 1px solid var(--sfl-border);
      background: var(--sfl-surface-2);
      font-size: var(--sfl-fs-sm);
    }
    :host(.question) {
      border: 2px solid var(--sfl-neg);
    }
    :host(.warning) {
      border: 2px solid var(--sfl-accent);
    }
    :host(.note) {
      border-style: dashed;
    }
    .code {
      font-family: var(--sfl-font-head);
      letter-spacing: 0.06em;
      color: var(--sfl-muted);
    }
    .text {
      flex: 1 1 220px;
    }
  `,
  template: `
    <sfl-rule-mark [kind]="kind()" />
    @if (code()) {
      <span class="code">{{ code() }}</span>
    }
    <span class="text"><ng-content /></span>
  `,
})
export class RuleNoteComponent {
  readonly kind = input.required<RuleMarkKind>();
  readonly code = input('');
}
