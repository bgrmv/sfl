import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  NotificationCountsStore,
  NotificationsService,
} from '@entities/notification';
import {
  NOTIFICATION_FOLDERS,
  type NotificationDTO,
  type NotificationFolder,
} from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import { FeatureService, KIT } from '@shared/ui/kit';
import { format } from 'date-fns';
import { forkJoin, type Subscription } from 'rxjs';
import { FOLDER_NAMES, notificationLine } from '../model/notification-line';

/**
 * The notifications of the signed-in person (S10.159): the folders with their unread, kept in the
 * address (`?folder=`), and one line for a kind and a game. A line opens the game where the news
 * is and becomes read.
 */
@Component({
  selector: 'sfl-notifications-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .folders {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .folders a {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: var(--sfl-target);
      padding: 0 12px;
      box-sizing: border-box;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
    }
    .folders a:hover {
      border-color: var(--sfl-accent);
      text-decoration: none;
    }
    .folders a[aria-current] {
      border-color: var(--sfl-accent);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    a:focus-visible {
      outline: 2px solid var(--sfl-text);
      outline-offset: 2px;
    }
    .count {
      min-width: 20px;
      padding: 0 5px;
      box-sizing: border-box;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-accent);
      color: var(--sfl-on-accent);
      font: 700 var(--sfl-fs-label) / 20px var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    [aria-current] .count {
      background: var(--sfl-on-accent);
      color: var(--sfl-accent);
    }
    .tools {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: flex-end;
      min-height: var(--sfl-target);
    }
    .list {
      margin: 0;
      padding: 0;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      list-style: none;
    }
    .list li + li {
      border-top: 1px solid var(--sfl-border);
    }
    .line {
      display: grid;
      grid-template-columns: 24px 1fr auto;
      gap: 2px 12px;
      align-items: center;
      padding: 12px var(--sfl-pad-card);
      color: var(--sfl-muted);
    }
    .line:hover {
      background: var(--sfl-surface-2);
      text-decoration: none;
    }
    .line:focus-visible {
      outline-offset: -2px;
    }
    .line sfl-icon {
      grid-row: span 2;
    }
    .text {
      min-width: 0;
      overflow-wrap: anywhere;
      font-size: var(--sfl-fs-body);
    }
    .details {
      grid-column: 2;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .dot {
      grid-column: 3;
      grid-row: 1 / span 2;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--sfl-accent);
    }
    .unread .text {
      color: var(--sfl-text);
      font-weight: 700;
    }
    .unread sfl-icon {
      color: var(--sfl-accent);
    }
    .more {
      justify-self: center;
    }
  `,
  template: `
    <div class="k-page k-page--narrow k-compact">
      <sfl-page-head
        title="Notifications"
        lead="What other people did with the games you fill and check. One line for a game: something new moves it up."
      />
      <nav aria-label="Folders">
        <ul class="folders">
          @for (f of folders(); track f.id) {
            <li>
              <a
                *sflPage="'/notifications'"
                routerLink="/notifications"
                [queryParams]="{ folder: f.id }"
                [attr.aria-current]="f.id === folder() ? 'page' : null"
                [attr.data-folder]="f.id ?? 'all'"
              >
                {{ f.name }}
                @if (f.unread) {
                  <span
                    class="count"
                    aria-hidden="true"
                  >
                    {{ f.unread > 99 ? '99+' : f.unread }}
                  </span>
                  <span class="k-visually-hidden">, {{ f.unread }} unread</span>
                }
              </a>
            </li>
          }
        </ul>
      </nav>

      <div class="tools">
        @if (hasNew()) {
          <button
            sflBtn
            type="button"
            data-new
            (click)="load()"
          >
            Show new
          </button>
        }
        <button
          sflBtn
          variant="ghost"
          type="button"
          data-read-all
          [disabled]="!unreadHere() || state() !== 'ready'"
          (click)="readAll()"
        >
          Mark all as read
        </button>
      </div>

      @switch (state()) {
        @case ('loading') {
          <sfl-state kind="loading" />
        }
        @case ('error') {
          <sfl-state
            kind="error"
            title="The notifications did not load"
          >
            <button
              sflBtn
              type="button"
              (click)="load()"
            >
              Try again
            </button>
          </sfl-state>
        }
        @default {
          @if (lines().length) {
            <ul
              class="list"
              [attr.aria-label]="name()"
            >
              @for (l of lines(); track l.id) {
                <li>
                  <a
                    class="line"
                    [class.unread]="!l.read"
                    [routerLink]="l.link | sflPage"
                    [queryParams]="l.query"
                    (click)="read(l.id, l.read)"
                  >
                    <sfl-icon
                      [name]="l.icon"
                      [size]="20"
                    />
                    <span class="text">
                      @if (!l.read) {
                        <span class="k-visually-hidden">Unread:</span>
                      }
                      {{ l.text }}
                    </span>
                    <span class="details">
                      {{ l.details }} ·
                      <time [attr.datetime]="l.at">{{ l.when }}</time>
                    </span>
                    @if (!l.read) {
                      <span
                        class="dot"
                        aria-hidden="true"
                      ></span>
                    }
                  </a>
                </li>
              }
            </ul>
            @if (next()) {
              <button
                sflBtn
                class="more"
                variant="ghost"
                type="button"
                data-more
                [disabled]="more()"
                (click)="loadMore()"
              >
                Show more
              </button>
            }
          } @else {
            <sfl-state
              [title]="folder() ? 'Nothing here' : 'No notifications yet'"
              [text]="empty()"
            />
          }
        }
      }
    </div>
  `,
})
export class NotificationsPageComponent {
  private readonly api = inject(NotificationsService);
  private readonly counts = inject(NotificationCountsStore);
  private readonly notify = injectNotifier();
  private readonly features = inject(FeatureService);
  private readonly gamePageOn = computed(() =>
    this.features.isOn('FF_PAGE_GAME'),
  );

  private readonly address = toSignal(inject(ActivatedRoute).queryParamMap);
  /** An unknown folder in the address is All. */
  protected readonly folder = computed<NotificationFolder | null>(() => {
    const asked = this.address()?.get('folder');
    return NOTIFICATION_FOLDERS.find(f => f === asked) ?? null;
  });
  protected readonly name = computed(() => this.nameOf(this.folder()));

  protected readonly folders = computed(() =>
    ([null, ...NOTIFICATION_FOLDERS] as const).map(id => ({
      id,
      name: this.nameOf(id),
      unread: this.unreadOf(id),
    })),
  );
  protected readonly unreadHere = computed(() => this.unreadOf(this.folder()));

  private readonly items = signal<readonly NotificationDTO[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly next = signal<string | null>(null);
  protected readonly more = signal(false);
  private request: Subscription | null = null;

  /** The unread of the folder when the list was read, less those read since. */
  private readonly seen = signal(0);
  /** Something came while the page is open: the list moves only when the person asks. */
  protected readonly hasNew = computed(
    () => this.state() === 'ready' && this.unreadHere() > this.seen(),
  );

  protected readonly lines = computed(() =>
    this.items().map(n => ({
      ...notificationLine(n, this.gamePageOn()),
      id: n.id,
      read: n.read,
      at: n.at,
      when: format(new Date(n.at), 'd MMM yyyy, HH:mm'),
    })),
  );

  protected readonly empty = computed(() => {
    switch (this.folder()) {
      case 'waiting':
        return 'No game waits for your confirmation.';
      case 'questions':
        return 'Questions to your games and answers to yours appear here.';
      case 'changes':
        return 'Changes of your games and of the games you voted for appear here.';
      case 'published':
        return 'Your games appear here when they are published or taken back.';
      default:
        return 'They appear when somebody checks, changes or publishes your games.';
    }
  });

  constructor() {
    effect(() => {
      this.folder();
      untracked(() => this.load());
    });
    effect(() => {
      const unread = this.unreadHere();
      untracked(() => this.seen.update(seen => Math.min(seen, unread)));
    });
  }

  private nameOf(id: NotificationFolder | null) {
    return id ? FOLDER_NAMES[id] : 'All';
  }

  private unreadOf(id: NotificationFolder | null) {
    const counts = this.counts.counts();
    return (id ? counts?.folders[id] : counts?.total) ?? 0;
  }

  protected load() {
    this.state.set('loading');
    this.more.set(false);
    this.request?.unsubscribe();
    // Together, so that the number of the unread is of this list
    this.request = forkJoin([this.api.list(this.folder()), this.api.counts()])
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) {
          this.state.set('error');
          return;
        }
        const [page, counts] = result.value;
        this.items.set(page.items);
        this.next.set(page.next);
        this.counts.set(counts);
        this.seen.set(this.unreadHere());
        this.state.set('ready');
      });
  }

  protected loadMore() {
    this.more.set(true);
    this.request = this.api
      .list(this.folder(), this.next())
      .pipe(toResult())
      .subscribe(result => {
        this.more.set(false);
        if (!result.ok) {
          this.notify.error(result.error);
          return;
        }
        const { items, next } = result.value;
        // A line that moved up meanwhile is not shown twice
        const shown = new Set(this.items().map(n => n.id));
        this.items.update(list => [
          ...list,
          ...items.filter(n => !shown.has(n.id)),
        ]);
        this.next.set(next);
      });
  }

  /** The line was opened. A failure is not told: the line stays unread. */
  protected read(id: string, read: boolean) {
    if (read) return;
    this.api
      .read(id)
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return;
        this.counts.set(result.value);
        this.markRead(n => n.id === id);
      });
  }

  protected readAll() {
    const folder = this.folder();
    const until = this.items()[0]?.at;
    this.api
      .readAll({ ...(folder ? { folder } : {}), ...(until ? { until } : {}) })
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) {
          this.notify.error(result.error);
          return;
        }
        this.counts.set(result.value);
        this.markRead(() => true);
      });
  }

  private markRead(which: (n: NotificationDTO) => boolean) {
    this.items.update(list =>
      list.map(n => (which(n) ? { ...n, read: true } : n)),
    );
  }
}
