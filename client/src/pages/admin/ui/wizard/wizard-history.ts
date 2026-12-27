import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { GameService } from '@entities/game';
import type { GameChangeDTO, GameHistoryDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';
import type { Subscription } from 'rxjs';
import { changeLine } from '../../model/wizard-history';
import { WizardState } from '../../model/wizard.state';
import { dateTimeText } from '@shared/lib/dates';

/**
 * Reviewer edits in "To check" (S10.158): what changed in the game since my last vote, and by
 * whom; before the first vote the whole history, version by version. Information only, it does
 * not stop the confirmation. Read when the panel is open and the game is another one than read
 * before: the versions are heavy and nobody needs them while filling the steps.
 */
@Component({
  selector: 'sfl-wizard-history',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      margin-top: 8px;
    }
    summary {
      min-height: var(--sfl-target);
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
      cursor: pointer;
    }
    summary:not(.head)::before {
      content: '▸';
    }
    details[open] > summary:not(.head)::before {
      content: '▾';
    }
    /* The same head as the sections of the list above */
    .head {
      padding: 0 4px;
      border-bottom: 1px solid var(--sfl-border);
      color: var(--sfl-text);
      font-weight: 600;
    }
    .head .name {
      flex: 1 1 auto;
    }
    .head:hover {
      color: var(--sfl-accent);
    }
    details[open] > .head .arrow {
      transform: rotate(90deg);
    }
    .count {
      min-width: 18px;
      height: 18px;
      padding: 0 4px;
      box-sizing: border-box;
      border-radius: 9px;
      background: var(--sfl-chip);
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-label) / 18px var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .line {
      width: 100%;
      min-height: var(--sfl-target);
      padding: 6px 0;
      border: 0;
      border-bottom: 1px solid var(--sfl-border);
      background: transparent;
      color: var(--sfl-text);
      font: inherit;
      font-size: var(--sfl-fs-sm);
      text-align: left;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    .line:hover:not(:disabled) {
      color: var(--sfl-accent);
    }
    .line:disabled {
      cursor: default;
    }
    .line:focus-visible,
    summary:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .who {
      color: var(--sfl-muted);
    }
    .versions {
      padding-left: 12px;
    }
    p {
      margin: 0;
      padding: 6px 0;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
  `,
  template: `
    <details
      data-reviewer-edits
      [open]="w.askedCheck() === 'edits'"
    >
      <summary class="head">
        <sfl-icon
          class="arrow"
          name="arrowRight"
          [size]="14"
        />
        <span class="name">Reviewer edits</span>
        @if (count(); as n) {
          <span class="count">{{ n }}</span>
        }
      </summary>
      @if (failed()) {
        <p role="alert">
          The history was not loaded.
          <button
            sflBtn
            size="sm"
            variant="ghost"
            type="button"
            (click)="load()"
          >
            Try again
          </button>
        </p>
      } @else if (history(); as h) {
        @if (!h.versions.length) {
          <p>
            No history yet: this game was saved before the changes were kept.
            They are kept from the next change on.
          </p>
        } @else {
          @if (since(); as lines) {
            @if (lines.length) {
              <ul aria-label="Changes since your last vote">
                @for (l of lines; track $index) {
                  <li>
                    <button
                      type="button"
                      class="line"
                      data-change
                      [disabled]="!w.open()[l.step]"
                      (click)="show(l.step)"
                    >
                      <b>{{ l.place }}</b>
                      ·
                      <sfl-people-text
                        [text]="l.text"
                        [people]="w.named()"
                      />
                      &ngsp;
                      <span class="who">· {{ l.who }}</span>
                    </button>
                  </li>
                }
              </ul>
            } @else {
              <p>Nothing changed since your last vote.</p>
            }
          } @else {
            <p>
              {{
                h.votedFor === null
                  ? 'You have not voted yet: this is the whole history.'
                  : 'The version you voted for is too old to compare with.'
              }}
            </p>
          }
          <details
            class="versions"
            data-versions
            [open]="!since()"
          >
            <summary>
              All versions
              <span class="count">{{ versions().length }}</span>
            </summary>
            @for (v of versions(); track v.n) {
              <details [attr.data-version]="v.n">
                <summary>{{ v.title }}</summary>
                @if (v.lines) {
                  <ul [attr.aria-label]="'Changes of ' + v.title">
                    @for (l of v.lines; track $index) {
                      <li>
                        <button
                          type="button"
                          class="line"
                          [disabled]="!w.open()[l.step]"
                          (click)="show(l.step)"
                        >
                          <b>{{ l.place }}</b>
                          ·
                          <sfl-people-text
                            [text]="l.text"
                            [people]="w.named()"
                          />
                        </button>
                      </li>
                    }
                  </ul>
                } @else {
                  <p>{{ v.note }}</p>
                }
              </details>
            }
          </details>
        }
      } @else {
        <p role="status">
          {{
            w.game().id ? 'Loading…' : 'The history begins with the first save.'
          }}
        </p>
      }
    </details>
  `,
})
export class WizardHistoryComponent {
  protected readonly w = inject(WizardState);
  private readonly api = inject(GameService);
  private readonly me = inject(AuthService).user;
  /** The panel is open: only then the history is read. */
  readonly active = input(false);
  /** A line was pressed and its step is open: the toolbar closes the panel. */
  readonly opened = output<void>();

  protected readonly history = signal<GameHistoryDTO | null>(null);
  protected readonly failed = signal(false);
  private request: Subscription | null = null;
  private readKey = '';

  /** A save raises the version, a vote changes the votes: then the history is another one. */
  private readonly key = computed(() => {
    const g = this.w.game();
    return g.id
      ? [
          g.id,
          g.version ?? 1,
          g.status,
          ...(g.confirmations ?? []).map(c => c.accountId),
        ].join('|')
      : '';
  });

  constructor() {
    effect(() => {
      const key = this.key();
      if (!this.active() || !key || key === this.readKey) return;
      untracked(() => this.load());
    });
  }

  protected load() {
    const id = this.w.game().id;
    if (!id) return;
    this.readKey = this.key();
    this.failed.set(false);
    this.request?.unsubscribe();
    this.request = this.api
      .history(id)
      .pipe(toResult())
      .subscribe(result =>
        result.match({
          ok: history => this.history.set(history),
          err: () => this.failed.set(true),
        }),
      );
  }

  private line(change: GameChangeDTO) {
    return changeLine(change, {
      player: id => this.w.nameOf(id),
      team: id => this.w.teamName(id),
    });
  }

  private who(by: string | null, name: string) {
    return by !== null && by === this.me()?.id ? 'you' : name;
  }

  protected readonly since = computed(() => {
    const h = this.history();
    if (!h?.since) return null;
    const names = new Map(h.versions.map(v => [v.n, this.who(v.by, v.name)]));
    return h.since.map(c => ({ ...this.line(c), who: names.get(c.n) ?? '' }));
  });

  /** The newest first. */
  protected readonly versions = computed(() =>
    (this.history()?.versions ?? [])
      .map((v, i) => {
        const when = dateTimeText(v.at);
        const lines = v.changes?.map(c => this.line(c)) ?? null;
        const what = lines
          ? `${lines.length} ${lines.length === 1 ? 'change' : 'changes'}`
          : v.n === 1 && v.by !== null
            ? 'created the game'
            : 'the first version kept';
        return {
          n: v.n,
          lines,
          title:
            v.by === null
              ? `Before the history · ${when}`
              : `${this.who(v.by, v.name)} · ${when} · ${what}`,
          note:
            v.by === null
              ? 'The game as it was before its changes were kept.'
              : i === 0 && v.n === 1
                ? 'The game was created: there is nothing to compare it with.'
                : 'The versions before it are no longer kept.',
        };
      })
      .reverse(),
  );

  protected readonly count = computed(
    () =>
      this.since()?.length ??
      this.versions().reduce((sum, v) => sum + (v.lines?.length ?? 0), 0),
  );

  protected show(step: number) {
    this.w.go(step);
    this.opened.emit();
  }
}
