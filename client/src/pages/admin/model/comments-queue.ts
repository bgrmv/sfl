import { inject, Service, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { CommentsService } from '@entities/comment';
import type { CommentInQueueDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { filter, switchMap } from 'rxjs';

/**
 * The comments that wait for a verdict, shared by the sidebar (the count), the
 * overview (the first ones) and the page of comments (all of them), so a verdict
 * in one place changes the others.
 */
@Service()
export class AdminCommentsQueue {
  private readonly service = inject(CommentsService);
  private readonly notify = injectNotifier();
  private readonly dialog = inject(MatDialog);

  readonly queue = signal<CommentInQueueDTO[]>([]);
  readonly loading = signal(true);
  private loaded = false;

  /** Loads once; a later call changes nothing. */
  load() {
    if (this.loaded) return;
    this.loaded = true;
    this.service
      .queue()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        result.match({
          ok: list => this.queue.set(list),
          err: error => {
            this.loaded = false;
            this.notify.error(error);
          },
        });
      });
  }

  verdict(
    comment: CommentInQueueDTO,
    status: 'approved' | 'rejected',
    reason?: string,
  ) {
    this.service
      .moderate(comment.id, reason ? { status, reason } : { status })
      .pipe(toResult())
      .subscribe(result =>
        result.match({
          ok: () => {
            this.drop(comment.id);
            this.notify.success(
              status === 'approved' ? 'Comment approved' : 'Comment rejected',
            );
          },
          err: error => this.notify.error(error),
        }),
      );
  }

  /** Asks first: the server deletes the comment for good (S11.15). */
  remove(comment: CommentInQueueDTO) {
    const data: ConfirmDialogData = {
      title: 'Delete the comment?',
      text: `The comment of ${comment.name} is deleted for good. To keep it off the site and in the history, reject it instead.`,
      confirmLabel: 'Delete comment',
    };
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
        ConfirmDialogComponent,
        { data, role: 'alertdialog' },
      )
      .afterClosed()
      .pipe(
        filter(Boolean),
        switchMap(() => this.service.delete(comment.id).pipe(toResult())),
      )
      .subscribe(result =>
        result.match({
          ok: () => {
            this.drop(comment.id);
            this.notify.success('Comment deleted');
          },
          err: error => this.notify.error(error),
        }),
      );
  }

  private drop(id: string) {
    this.queue.update(list => list.filter(c => c.id !== id));
  }
}
