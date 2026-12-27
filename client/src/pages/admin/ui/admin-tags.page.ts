import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { countOf, TagsService } from '@entities/tag';
import { normalizeTagLabel, parseTagList } from '@sfl/domain';
import { TAG_DESCRIPTION_MAX, type ApiResult, type TagDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { injectNotifier } from '@shared/store/inject-notifier';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';

/**
 * The tags of the league (S14.6): a rename keeps the old name as an alias, a merge moves every
 * link of one tag to another, a delete takes the tag off everything. The last two are asked about
 * with the number of places.
 */
@Component({
  selector: 'sfl-admin-tags-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .name {
      font-family: var(--sfl-font-head);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    form {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      width: 100%;
    }
    .error {
      margin: 0;
      color: var(--sfl-neg);
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_TAGS'"
    >
      <sfl-page-head
        title="Tags"
        lead="Keep the list clean: rename, join two tags into one, delete what is not needed. Old names keep working."
      />
      <sfl-card
        flag="FF_ADMIN_PAGE_TAGS"
        [title]="'All tags · ' + tags().length"
      >
        <div class="k-field">
          <label for="tags-find">Find a tag</label>
          <input
            id="tags-find"
            class="k-input"
            type="search"
            autocomplete="off"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
        @if (failed()) {
          <sfl-state
            kind="error"
            title="The tags did not load"
          >
            <button
              sflBtn
              type="button"
              (click)="load()"
            >
              Try again
            </button>
          </sfl-state>
        } @else if (loading()) {
          <sfl-state kind="loading" />
        } @else if (!shown().length) {
          <sfl-state
            [title]="tags().length ? 'No tag found' : 'No tags yet'"
            text="A tag is made when it is put on a game, a player or a photo."
          />
        } @else {
          <ul class="k-list">
            @for (tag of shown(); track tag.id) {
              <li>
                @if (editing() === tag.id) {
                  <form
                    [attr.aria-label]="'Edit the tag ' + tag.label"
                    (submit)="$event.preventDefault(); save(tag)"
                  >
                    <div class="k-field">
                      <label for="tag-label">Name</label>
                      <input
                        id="tag-label"
                        class="k-input"
                        autocomplete="off"
                        [value]="label()"
                        (input)="label.set($any($event.target).value)"
                      />
                      <span class="k-hint">
                        {{
                          clean()
                            ? 'Saved as #' + clean()
                            : 'English letters and digits, 2 to 40'
                        }}
                      </span>
                    </div>
                    <div class="k-field">
                      <label for="tag-aliases">Aliases, by commas</label>
                      <input
                        id="tag-aliases"
                        class="k-input"
                        autocomplete="off"
                        [value]="aliases()"
                        (input)="aliases.set($any($event.target).value)"
                      />
                    </div>
                    <div class="k-field">
                      <label for="tag-description">Description</label>
                      <input
                        id="tag-description"
                        class="k-input"
                        autocomplete="off"
                        [attr.maxlength]="descriptionMax"
                        [value]="description()"
                        (input)="description.set($any($event.target).value)"
                      />
                    </div>
                    @if (error()) {
                      <p
                        class="error"
                        role="alert"
                      >
                        {{ error() }}
                      </p>
                    }
                    <div class="k-row">
                      <button
                        sflBtn
                        type="submit"
                        [disabled]="!clean() || !!badAliases() || busy()"
                      >
                        Save
                      </button>
                      <button
                        sflBtn
                        variant="ghost"
                        type="button"
                        (click)="editing.set(null)"
                      >
                        Cancel
                      </button>
                      @if (badAliases()) {
                        <span class="k-small error">
                          Not a tag: {{ badAliases() }}
                        </span>
                      }
                    </div>
                    <div class="k-field">
                      <span
                        class="k-label"
                        aria-hidden="true"
                      >
                        Merge into another tag
                      </span>
                      <sfl-select
                        label="Merge into another tag"
                        placeholder="Find the tag that stays"
                        [options]="others()"
                        [value]="null"
                        [disabled]="busy()"
                        (valueChange)="askMerge(tag, $event)"
                      />
                    </div>
                  </form>
                } @else {
                  <span class="k-grow">
                    <a
                      class="name"
                      [routerLink]="['/tags', tag.slug] | sflPage"
                    >
                      #{{ tag.label }}
                    </a>
                    <span class="k-muted k-small">
                      {{ places(tag) }}
                      @if (tag.aliases.length) {
                        · also {{ tag.aliases.join(', ') }}
                      }
                    </span>
                  </span>
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    [attr.aria-label]="'Edit the tag ' + tag.label"
                    (click)="edit(tag)"
                  >
                    Edit
                  </button>
                  <button
                    sflBtn
                    size="sm"
                    variant="danger"
                    type="button"
                    [attr.aria-label]="'Delete the tag ' + tag.label"
                    [disabled]="busy()"
                    (click)="askDelete(tag)"
                  >
                    Delete
                  </button>
                }
              </li>
            }
          </ul>
        }
      </sfl-card>
    </div>
  `,
})
export class AdminTagsPageComponent {
  private readonly api = inject(TagsService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = injectNotifier();

  protected readonly descriptionMax = TAG_DESCRIPTION_MAX;
  protected readonly tags = signal<readonly TagDTO[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly query = signal('');

  protected readonly editing = signal<string | null>(null);
  protected readonly label = signal('');
  protected readonly aliases = signal('');
  protected readonly description = signal('');
  protected readonly error = signal('');
  protected readonly clean = computed(() => normalizeTagLabel(this.label()));
  private readonly parsed = computed(() => parseTagList(this.aliases()));
  protected readonly badAliases = computed(() =>
    this.parsed().rejected.join(', '),
  );

  /** Unlike the public map, the tags nobody uses are here too: they wait to be deleted. */
  protected readonly shown = computed(() => {
    const asked = this.query()
      .toLowerCase()
      .replace(/[#\s_-]/g, '');
    return this.tags().filter(tag =>
      [tag.label, ...tag.aliases].some(n => n.toLowerCase().includes(asked)),
    );
  });
  protected readonly others = computed(() =>
    this.tags()
      .filter(tag => tag.id !== this.editing())
      .map(tag => ({ id: tag.id, label: `#${tag.label}` })),
  );

  constructor() {
    this.load();
  }

  protected load() {
    this.failed.set(false);
    this.loading.set(true);
    this.api
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.failed.set(true);
        this.tags.set(result.value);
      });
  }

  protected places(tag: TagDTO) {
    const { games, players, media } = tag.counts;
    const said = [
      [games, 'game'] as const,
      [players, 'player'] as const,
      [media, 'photo'] as const,
    ]
      .filter(([n]) => n > 0)
      .map(([n, what]) => `${n} ${what}${n === 1 ? '' : 's'}`);
    return said.join(', ') || 'not used';
  }

  protected edit(tag: TagDTO) {
    this.editing.set(tag.id);
    this.label.set(tag.label);
    this.aliases.set(tag.aliases.join(', '));
    this.description.set(tag.description);
    this.error.set('');
  }

  protected save(tag: TagDTO) {
    const label = this.clean();
    if (!label || this.badAliases()) return;
    this.busy.set(true);
    this.api
      .update(tag.id, {
        label,
        aliases: this.parsed().labels,
        description: this.description().trim(),
      })
      .pipe(toResult())
      .subscribe(result => this.done(result, 'Tag saved'));
  }

  protected askMerge(tag: TagDTO, intoId: string | null) {
    const into = this.tags().find(t => t.id === intoId);
    if (!into) return;
    this.confirm(
      {
        title: `Merge #${tag.label} into #${into.label}?`,
        text: `#${tag.label} goes away: ${this.places(tag)} move to #${into.label}. Its name stays as an alias. This cannot be undone.`,
        confirmLabel: 'Merge',
      },
      () =>
        this.api
          .merge(tag.id, into.id)
          .pipe(toResult())
          .subscribe(result => this.done(result, 'Tags merged')),
    );
  }

  protected askDelete(tag: TagDTO) {
    this.confirm(
      {
        title: `Delete #${tag.label}?`,
        text: countOf(tag, 'All')
          ? `It is taken off ${this.places(tag)}. This cannot be undone.`
          : 'Nothing uses it. This cannot be undone.',
        confirmLabel: 'Delete',
      },
      () =>
        this.api
          .delete(tag.id)
          .pipe(toResult())
          .subscribe(result => this.done(result, 'Tag deleted')),
    );
  }

  private confirm(data: ConfirmDialogData, act: () => void) {
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((yes: boolean) => {
        if (!yes) return;
        this.busy.set(true);
        act();
      });
  }

  private done(result: ApiResult<unknown>, message: string) {
    this.busy.set(false);
    if (!result.ok) {
      const text = apiErrorMessage(result.error);
      this.error.set(text);
      this.notify.fail(text);
      return;
    }
    this.error.set('');
    this.editing.set(null);
    this.notify.success(message);
    // The counts and the aliases of other tags may have changed too
    this.load();
  }
}
