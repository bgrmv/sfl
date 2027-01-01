import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { COMMENT_TEXT_MAX, type CommentDTO } from '@sfl/schemas';
import { MemorialRibbonComponent, PersonNameComponent } from '@shared/ui/kit';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { catchError, of, switchMap } from 'rxjs';
import { CommentsService } from '../api/comments.service';
import { dayText } from '@shared/lib/dates';
import { COMMENT_TEXTS } from '../i18n';
import { authorText } from '@shared/i18n/league/author-text';

/**
 * The comments of a game: the approved ones as plain text (the template
 * interpolates, so tags and links stay text) and a form for a signed-in person,
 * who writes under the name of the profile (S10.92). A new comment waits for the
 * moderator, the author is told so; a guest is offered to sign in.
 */
@Component({
  selector: 'sfl-game-comments',
  imports: [MemorialRibbonComponent, PersonNameComponent, RouterLink],
  providers: [CommentsService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (comments().length) {
      <ul class="k-list">
        @for (c of comments(); track c.id) {
          <li>
            <div>
              <b>
                <sfl-person-name
                  [of]="c.playerId"
                  [text]="authorText(c.name)"
                />
              </b>
              @if (c.deceased) {
                <sfl-memorial-ribbon />
              }
              <span class="k-muted k-small">{{ when(c) }}</span>
              <div class="text">{{ c.text }}</div>
            </div>
          </li>
        }
      </ul>
    } @else {
      <p class="k-muted">{{ t().none }}</p>
    }

    @if (auth.user()) {
      <form
        class="k-col"
        (submit)="$event.preventDefault(); send()"
      >
        <div class="k-field">
          <label [attr.for]="id + '-text'">{{ t().text }}</label>
          <textarea
            [id]="id + '-text'"
            class="k-textarea"
            [attr.maxlength]="max"
            [value]="text()"
            (input)="text.set($any($event.target).value)"
          ></textarea>
        </div>
        @if (error(); as message) {
          <p
            class="k-hint"
            role="alert"
          >
            {{ message }}
          </p>
        }
        @if (sent()) {
          <p
            class="k-hint"
            role="status"
          >
            {{ t().thanks }}
          </p>
        }
        <button
          sflBtn
          type="submit"
          [disabled]="sending() || !ready()"
        >
          {{ sending() ? t().sending : t().send }}
        </button>
      </form>
    } @else {
      <p class="k-muted">
        <a
          class="k-link"
          routerLink="/sign-in"
          [queryParams]="{ returnUrl: router.url }"
          [textContent]="t().signIn"
        ></a>
        &ngsp;
        {{ t().toComment }}
      </p>
    }
  `,
  styles: `
    .text {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class GameCommentsComponent {
  protected readonly authorText = authorText;
  protected readonly t = COMMENT_TEXTS;
  readonly gameId = input.required<string>();

  private readonly service = inject(CommentsService);
  protected readonly auth = inject(AuthService);
  protected readonly router = inject(Router);
  protected readonly id = `comments-${Math.random().toString(36).slice(2, 8)}`;
  protected readonly max = COMMENT_TEXT_MAX;

  protected readonly text = signal('');
  protected readonly sending = signal(false);
  /** Send opens for a comment the server takes: 2 to the most characters, spaces aside. */
  protected readonly ready = computed(() => {
    const length = this.text().trim().length;
    return length >= 2 && length <= this.max;
  });
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly comments = toSignal(
    toObservable(this.gameId).pipe(
      switchMap(id => this.service.find(id)),
      catchError(() => of([] as CommentDTO[])),
    ),
    { initialValue: [] as CommentDTO[] },
  );

  protected when(comment: CommentDTO): string {
    return comment.createdAt ? ` · ${dayText(comment.createdAt)}` : '';
  }

  protected send() {
    if (this.sending()) return;
    this.sending.set(true);
    this.sent.set(false);
    this.error.set(null);
    this.service
      .create({
        gameId: this.gameId(),
        text: this.text(),
      })
      .pipe(toResult())
      .subscribe(result => {
        this.sending.set(false);
        result.match({
          ok: () => {
            this.text.set('');
            this.sent.set(true);
          },
          err: error => this.error.set(apiErrorMessage(error)),
        });
      });
  }
}
