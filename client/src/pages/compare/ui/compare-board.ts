import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';

export interface BoardSide {
  id: string;
  name: string;
  no: number | null;
  form: string;
  formInjured: readonly number[];
}

/** The two people face to face and the outcome in words (board CompareNew, S10.194). */
@Component({
  selector: 'sfl-compare-board',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The board is dark in the light theme too (S10.50)
  host: { 'data-theme': 'dark' },
  styles: `
    :host {
      display: grid;
      gap: 20px;
      padding: 24px;
      background: var(--sfl-score-bg);
      color: var(--sfl-text);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .sides {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 24px;
    }
    .side {
      display: flex;
      align-items: center;
      gap: 18px;
      min-width: 0;
    }
    .side.b {
      flex-direction: row-reverse;
      text-align: right;
    }
    .who {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      min-width: 0;
    }
    .b .who {
      align-items: flex-end;
    }
    h2 {
      margin: 0;
      font: 600 var(--sfl-fs-h1) / 1.15 var(--sfl-font-head);
      text-transform: uppercase;
      letter-spacing: 0.02em;
      overflow-wrap: anywhere;
    }
    .vs {
      font: 600 var(--sfl-fs-h1) / 1.1 var(--sfl-font-head);
      color: var(--sfl-accent);
    }
    .summary {
      margin: 0;
      padding-top: 16px;
      border-top: 1px solid var(--sfl-border);
      text-align: center;
    }
    @media (max-width: 720px) {
      :host {
        gap: 14px;
        padding: 16px;
      }
      .sides {
        align-items: start;
        gap: 8px;
      }
      .side,
      .side.b {
        flex-direction: column;
        gap: 8px;
        text-align: center;
      }
      .who,
      .b .who {
        align-items: center;
      }
      h2 {
        font-size: var(--sfl-fs-h2-compact);
      }
      .vs {
        margin-top: 24px;
        font-size: var(--sfl-fs-h2);
      }
      .summary {
        padding-top: 12px;
      }
    }
  `,
  template: `
    <div class="sides">
      @for (s of shown(); track s.key) {
        @if (s.key === 'b') {
          <span
            class="vs"
            aria-hidden="true"
          >
            VS
          </span>
        }
        <div
          class="side"
          [class.b]="s.key === 'b'"
          [attr.data-side]="s.key"
        >
          <sfl-shirt
            [color]="s.color"
            [number]="s.side.no"
            [size]="88"
            [named]="true"
          />
          <div class="who">
            <h2>
              <sfl-person-name
                [of]="s.side.id"
                [text]="s.side.name"
              />
            </h2>
            @if (s.side.form) {
              <sfl-form-dots
                [form]="s.side.form"
                [injured]="s.side.formInjured"
              />
            }
          </div>
        </div>
      }
    </div>
    @if (summary(); as text) {
      <p
        class="summary"
        data-summary
      >
        <sfl-people-text
          [text]="text"
          [people]="[a(), b()]"
        />
      </p>
    }
  `,
})
export class CompareBoardComponent {
  readonly a = input.required<BoardSide>();
  readonly b = input.required<BoardSide>();
  /** Empty while the answer is on its way. */
  readonly summary = input('');

  protected readonly shown = computed(() => [
    { key: 'a', side: this.a(), color: 'var(--sfl-team-yellow)' },
    { key: 'b', side: this.b(), color: 'var(--sfl-team-red)' },
  ]);
}
