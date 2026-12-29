import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { BackupDump, BackupReason, BackupStatus } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { dateTimeText } from '@shared/lib/dates';
import { KIT } from '@shared/ui/kit';
import { injectNotifier } from '@shared/store/inject-notifier';
import { BackupsService } from '../api/backups.service';
import { space } from '../model/media-bulk';

/** While a dump runs the page asks often, else once a minute. */
const WHILE_RUNNING = 3000;
const IDLE = 60_000;
const REASONS: Record<BackupReason, string> = {
  schedule: 'Schedule',
  manual: 'Button',
  predeploy: 'Deploy',
  premigration: 'Migration',
};

/** Dumps of the database: make, check, download (S6.12). Restoring is done by hand. */
@Component({
  selector: 'sfl-admin-backups-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .scroll {
      overflow-x: auto;
    }
    .state {
      display: flex;
      flex-wrap: wrap;
      gap: 4px var(--sfl-gap-lg);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--sfl-gap);
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_BACKUPS'"
    >
      <sfl-page-head
        title="Backups"
        lead="Encrypted copies of the database on the server, checked by restoring them."
      >
        <button
          sflBtn
          type="button"
          variant="ghost"
          (click)="refresh()"
        >
          Refresh
        </button>
        <button
          sflBtn
          type="button"
          [disabled]="!state() || state()!.running || starting()"
          (click)="create()"
        >
          Create database dump
        </button>
      </sfl-page-head>

      @if (failed()) {
        <p
          class="k-callout"
          role="alert"
        >
          The server did not tell about the dumps. Try Refresh.
        </p>
      } @else if (!state()) {
        <sfl-state kind="loading" />
      }
      @if (state(); as s) {
        @if (s.stale) {
          <p
            class="k-callout"
            role="alert"
          >
            The last checked dump is older than 26 hours, or there is none.
          </p>
        }
        @if (s.lastError; as error) {
          <p
            class="k-callout"
            role="alert"
          >
            Last error, {{ when(error.at) }}: {{ error.text }}
          </p>
        }
        @if (s.running) {
          <p
            class="k-callout"
            role="status"
          >
            A dump is running.
          </p>
        }
        <ul class="state k-small k-muted">
          <li>
            Last checked dump:
            {{ s.verifiedAt ? when(s.verifiedAt) : 'none' }}
          </li>
          <li>
            Next by schedule:
            {{ s.nextAt ? when(s.nextAt) : 'off (BACKUP_ENABLED)' }}
          </li>
          <li>Dumps take {{ space(s.used) }}</li>
          <li>Free on the disk {{ space(s.free) }}</li>
        </ul>

        <sfl-card
          flag="FF_ADMIN_PAGE_BACKUPS"
          title="Dumps"
        >
          @if (!s.dumps.length) {
            <sfl-state
              title="No dumps yet"
              text="The first one comes with the schedule, or make it with the button."
            />
          } @else {
            <div class="scroll">
              <table class="k-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Made by</th>
                    <th>Size</th>
                    <th>Check</th>
                    <th><span class="k-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of s.dumps; track d.name) {
                    <tr>
                      <td>{{ when(d.at) }}</td>
                      <td>{{ reasons[d.reason] }}</td>
                      <td>{{ d.size ? space(d.size) : 'no file' }}</td>
                      <td>
                        @if (d.verified) {
                          <sfl-badge tone="accent">Checked</sfl-badge>
                        } @else {
                          <sfl-badge tone="neg">Not checked</sfl-badge>
                          @if (d.error) {
                            <div class="k-small k-muted">{{ d.error }}</div>
                          }
                        }
                      </td>
                      <td>
                        <div class="actions">
                          <button
                            sflBtn
                            type="button"
                            variant="ghost"
                            size="sm"
                            [attr.aria-expanded]="opened() === d.name"
                            (click)="toggle(d)"
                          >
                            {{
                              opened() === d.name
                                ? 'Hide collections'
                                : 'Show collections'
                            }}
                          </button>
                          @if (d.size) {
                            <button
                              sflBtn
                              type="button"
                              variant="secondary"
                              size="sm"
                              [disabled]="saving() === d.name"
                              (click)="download(d)"
                            >
                              Download
                            </button>
                          }
                        </div>
                      </td>
                    </tr>
                    @if (opened() === d.name) {
                      <tr>
                        <td colspan="5">
                          <ul class="state">
                            @for (c of collections(d); track c[0]) {
                              <li>{{ c[0] }}: {{ c[1] }}</li>
                            } @empty {
                              <li>Not counted</li>
                            }
                          </ul>
                        </td>
                      </tr>
                    }
                  }
                </tbody>
              </table>
            </div>
          }
          <p class="k-hint">
            The files are encrypted to the key of the owner. How to open and
            restore one: docs/runbooks/mongo-backup.md.
          </p>
        </sfl-card>
      }
    </div>
  `,
})
export class AdminBackupsPageComponent {
  private readonly api = inject(BackupsService);
  private readonly notify = injectNotifier();
  private readonly destroyed = inject(DestroyRef);
  protected readonly space = space;
  protected readonly when = dateTimeText;
  protected readonly reasons = REASONS;

  protected readonly state = signal<BackupStatus | undefined>(undefined);
  protected readonly failed = signal(false);
  protected readonly starting = signal(false);
  protected readonly opened = signal('');
  protected readonly saving = signal('');
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.destroyed.onDestroy(() => clearTimeout(this.timer));
    this.refresh();
  }

  protected refresh(): void {
    clearTimeout(this.timer);
    this.api
      .status()
      .pipe(toResult(), takeUntilDestroyed(this.destroyed))
      .subscribe(result => {
        this.failed.set(!result.ok);
        if (result.ok) this.state.set(result.value);
        clearTimeout(this.timer);
        this.timer = setTimeout(
          () => this.tick(),
          result.ok && result.value.running ? WHILE_RUNNING : IDLE,
        );
      });
  }

  /** A tab nobody looks at asks nothing, unless it waits for a dump. */
  private tick(): void {
    if (!document.hidden || this.state()?.running) return this.refresh();
    this.timer = setTimeout(() => this.tick(), IDLE);
  }

  protected create(): void {
    this.starting.set(true);
    this.api
      .create()
      .pipe(toResult(), takeUntilDestroyed(this.destroyed))
      .subscribe(result => {
        this.starting.set(false);
        if (!result.ok) this.notify.fail(apiErrorMessage(result.error));
        this.refresh();
      });
  }

  protected toggle(dump: BackupDump): void {
    this.opened.update(name => (name === dump.name ? '' : dump.name));
  }

  protected collections(dump: BackupDump): [string, number][] {
    return Object.entries(dump.collections).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  }

  /** By a request with the token: the address of the file opens nothing by itself. */
  protected download(dump: BackupDump): void {
    this.saving.set(dump.name);
    this.api
      .download(dump.name)
      .pipe(toResult(), takeUntilDestroyed(this.destroyed))
      .subscribe(result => {
        this.saving.set('');
        if (!result.ok) return this.notify.fail(apiErrorMessage(result.error));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(result.value);
        link.download = dump.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      });
  }
}
