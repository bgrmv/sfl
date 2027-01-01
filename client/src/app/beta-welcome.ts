import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { PageLinkPipe } from '@shared/ui/kit/feature';
import { IconComponent } from '@shared/ui/kit/icon';
import { ButtonDirective } from '@shared/ui/kit/primitives';
import { SHELL_TEXTS } from '@shared/i18n/shell';

export interface WelcomeLink {
  readonly name: string;
  readonly href: string;
  readonly icon: string;
  /** What the person finds there, in a few words. */
  readonly about: string;
}

/**
 * The window of the first visit (S10.173): the site is a beta, and these pages work now.
 * The list is the main menu of the person, so it follows the flags by itself.
 */
@Component({
  selector: 'sfl-beta-welcome',
  imports: [
    MatDialogActions,
    MatDialogContent,
    MatDialogTitle,
    RouterLink,
    PageLinkPipe,
    IconComponent,
    ButtonDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* Flex: Material puts an empty element before the text, and its space moved the title */
    h2 {
      display: flex;
      align-items: center;
    }
    .beta {
      margin-left: 8px;
      padding: 2px 8px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font: 700 var(--sfl-fs-sm) var(--sfl-font-body);
    }
    p {
      margin: 0 0 12px;
    }
    h3 {
      margin: 20px 0 4px;
    }
    a {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 32px;
      color: var(--sfl-text);
      text-decoration: none;
    }
    a:hover {
      color: var(--sfl-link);
    }
    a sfl-icon {
      flex: none;
      color: var(--sfl-accent);
    }
    a strong,
    a span {
      display: block;
    }
  `,
  template: `
    <ng-template #window>
      <h2 mat-dialog-title>
        {{ t().title }}
        <span class="beta">{{ t().beta }}</span>
      </h2>
      <mat-dialog-content>
        <div id="beta-welcome-text">
          <p>
            {{ t().what }}
          </p>
          <p>
            {{ t().state }}
          </p>
        </div>
        @if (links().length) {
          <h3 id="beta-welcome-list">{{ t().list }}</h3>
          <ul
            class="k-list"
            aria-labelledby="beta-welcome-list"
          >
            @for (l of links(); track l.href) {
              <li>
                <a
                  [routerLink]="l.href | sflPage"
                  (click)="close()"
                >
                  <sfl-icon
                    [name]="l.icon"
                    [size]="20"
                    weight="bold"
                  />
                  <span>
                    <strong>{{ l.name }}</strong>
                    <span class="k-muted k-small">{{ l.about }}</span>
                  </span>
                </a>
              </li>
            }
          </ul>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button
          sflBtn
          type="button"
          cdkFocusInitial
          (click)="close()"
        >
          {{ t().close }}
        </button>
      </mat-dialog-actions>
    </ng-template>
  `,
})
export class BetaWelcomeComponent {
  readonly links = input.required<readonly WelcomeLink[]>();
  /** The person closed it, whatever the way: the button, a link, Escape, a click outside. */
  readonly closed = output<void>();

  protected readonly t = computed(() => SHELL_TEXTS().welcome);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly template =
    viewChild.required<TemplateRef<unknown>>('window');
  private ref?: MatDialogRef<unknown>;

  constructor() {
    afterNextRender(() => {
      this.ref = this.dialog.open(this.template(), {
        width: '520px',
        maxWidth: 'calc(100vw - 24px)',
        ariaDescribedBy: 'beta-welcome-text',
      });
      this.ref
        .afterClosed()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.closed.emit());
    });
    // Not due any more (a sign-in, the flag went off): the window leaves unseen
    this.destroyRef.onDestroy(() => this.ref?.close());
  }

  protected close(): void {
    this.ref?.close();
  }
}
