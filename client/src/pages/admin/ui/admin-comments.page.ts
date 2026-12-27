import {
  ChangeDetectionStrategy,
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CommentFlag, CommentInQueueDTO } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';
import { AdminCommentsQueue } from '../model/comments-queue';
import { dateTimeText } from '@shared/lib/dates';

/** What the automatic stage marks, as the moderator reads it (S10.92). */
export const FLAG_LABELS: Record<CommentFlag, string> = {
  link: 'Has a link',
  long: 'Long',
  repeat: 'Repeats an earlier one',
  rate: 'Many in a short time',
};

/**
 * Moderation of comments (S10.22, S10.92). LIVE (FF_ADMIN_PAGE_COMMENTS): the queue of
 * comments that wait, with what the automatic stage marked; approve, reject,
 * delete. The text is shown as plain text.
 */
@Component({
  selector: 'sfl-admin-comments-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_COMMENTS'"
    >
      <sfl-page-head
        title="Comments"
        lead="Comments of signed-in people wait here until you approve them. Visitors see only the approved ones."
      />
      <sfl-card
        flag="FF_ADMIN_PAGE_COMMENTS"
        [sflKeepPlace]="queue()"
        [title]="'Waiting for review · ' + queue().length"
      >
        @if (loading()) {
          <sfl-state kind="loading" />
        } @else if (!queue().length) {
          <sfl-state
            title="The queue is empty"
            text="New comments appear here."
          />
        } @else {
          <ul class="k-list">
            @for (c of queue(); track c.id) {
              <li [attr.data-row]="c.id">
                <div class="k-grow">
                  <b>
                    <sfl-person-name
                      [of]="c.authorId"
                      [text]="c.name"
                    />
                  </b>
                  &ngsp;
                  @if (c.authorId && canOpenAccounts) {
                    <a
                      class="k-small"
                      [routerLink]="['/admin/users', c.authorId] | sflPage"
                    >
                      account
                    </a>
                  }
                  <span class="k-muted k-small">{{ when(c) }}</span>
                  <div class="text">{{ c.text }}</div>
                  @if (c.flags.length) {
                    <div
                      class="flags"
                      aria-label="Marked by the automatic check"
                    >
                      @for (f of c.flags; track f) {
                        <sfl-badge tone="neg">{{ label(f) }}</sfl-badge>
                      }
                    </div>
                  } @else {
                    <span class="k-muted k-small">
                      Passed the automatic check
                    </span>
                  }
                </div>
                @if (rejecting() === c.id) {
                  <input
                    class="k-input"
                    maxlength="200"
                    aria-label="Why it is rejected (optional)"
                    placeholder="Why (optional)"
                    [value]="reason()"
                    (input)="reason.set($any($event.target).value)"
                  />
                  <button
                    sflBtn
                    size="sm"
                    variant="danger"
                    type="button"
                    (click)="reject(c)"
                  >
                    Reject comment
                  </button>
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    (click)="cancelReject(c)"
                  >
                    Cancel
                  </button>
                } @else {
                  <button
                    sflBtn
                    size="sm"
                    type="button"
                    (click)="verdict(c, 'approved')"
                  >
                    Approve
                  </button>
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    data-reject
                    (click)="startReject(c)"
                  >
                    Reject
                  </button>
                }
                <button
                  sflBtn
                  size="sm"
                  variant="danger"
                  type="button"
                  (click)="remove(c)"
                >
                  Delete
                </button>
              </li>
            }
          </ul>
        }
        <p class="k-hint">
          The text is plain text, links are not active. The public list has no
          e-mail and no account of the author.
        </p>
      </sfl-card>
    </div>
  `,
  styles: `
    .text {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
    .flags {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
    }
  `,
})
export class AdminCommentsPageComponent {
  private readonly comments = inject(AdminCommentsQueue);
  /** The profile of the author opens for those who may open accounts (S10.96). */
  protected readonly canOpenAccounts = inject(AuthService).can('users.roles');
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly rejecting = signal<string | null>(null);
  protected readonly reason = signal('');

  protected readonly queue = this.comments.queue;
  protected readonly loading = this.comments.loading;

  constructor() {
    this.comments.load();
  }

  protected when(comment: CommentInQueueDTO): string {
    return comment.createdAt ? ` · ${dateTimeText(comment.createdAt)}` : '';
  }

  protected verdict(
    comment: CommentInQueueDTO,
    status: 'approved' | 'rejected',
  ) {
    this.comments.verdict(comment, status);
  }

  protected startReject(comment: CommentInQueueDTO) {
    this.reason.set('');
    this.rejecting.set(comment.id);
    this.focusIn(comment, 'input');
  }

  protected cancelReject(comment: CommentInQueueDTO) {
    this.rejecting.set(null);
    this.focusIn(comment, '[data-reject]');
  }

  /** The pressed button is replaced: the focus goes on to what took its place (S11.15). */
  private focusIn(comment: CommentInQueueDTO, selector: string) {
    afterNextRender(
      () =>
        this.host
          .querySelector<HTMLElement>(
            `[data-row="${CSS.escape(comment.id)}"] ${selector}`,
          )
          ?.focus(),
      { injector: this.injector },
    );
  }

  /** The reason goes into the history of the comment (S10.92); it stays if the server refuses. */
  protected reject(comment: CommentInQueueDTO) {
    this.comments.verdict(
      comment,
      'rejected',
      this.reason().trim() || undefined,
    );
  }

  protected label(flag: CommentFlag): string {
    return FLAG_LABELS[flag];
  }

  protected remove(comment: CommentInQueueDTO) {
    this.comments.remove(comment);
  }
}
