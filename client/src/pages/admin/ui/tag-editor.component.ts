import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { TagsService, type Tagged } from '@entities/tag';
import { TAGS_MAX, type TagDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { chosenLabels, tagChoices, type TagChoice } from '../model/tag-choice';

let editors = 0;

/**
 * The tags of a game, a player or a photo (S14.3). A list by commas (typed or pasted from a chat)
 * is sorted into Existing, Looks like and New; the person ticks what to take. A tag is saved at
 * once by its own route: the form around it does not become "changed".
 */
@Component({
  selector: 'sfl-tag-editor',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding-left: 12px;
      border: 1px solid color-mix(in srgb, var(--sfl-muted) 65%, var(--sfl-bg));
      border-radius: var(--sfl-radius);
      font-family: var(--sfl-font-head);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
      resize: vertical;
    }
    fieldset {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      margin-bottom: 4px;
      padding: 0;
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
    }
    .choice {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
    }
    .choice input {
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--sfl-accent);
    }
    .similar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 20px;
    }
    p {
      margin: 0;
    }
    .error {
      color: var(--sfl-neg);
    }
  `,
  template: `
    @if (current().length) {
      <ul aria-label="Tags put">
        @for (tag of current(); track tag.id) {
          <li class="chip">
            #{{ tag.label }}
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-label]="'Remove the tag ' + tag.label"
              [disabled]="disabled() || saving()"
              (click)="remove(tag)"
            >
              ×
            </button>
          </li>
        }
      </ul>
    } @else if (!loading()) {
      <p class="k-muted k-small">No tags yet.</p>
    }

    <div class="k-field">
      <label [for]="id">Add tags</label>
      <textarea
        class="k-input"
        rows="2"
        placeholder="comeback, late winner, rain"
        [id]="id"
        [attr.aria-describedby]="id + '-hint'"
        [value]="text()"
        [disabled]="disabled() || saving()"
        (input)="text.set($any($event.target).value)"
        (keydown.enter)="check($event)"
      ></textarea>
      <span
        class="k-hint"
        [id]="id + '-hint'"
      >
        English, by commas or one a line. They are checked against the tags the
        league has before anything is saved.
      </span>
    </div>
    <div class="k-row">
      <button
        sflBtn
        variant="secondary"
        type="button"
        [disabled]="!text().trim() || disabled() || loading() || saving()"
        (click)="check()"
      >
        Check
      </button>
      <ng-content />
    </div>

    <div aria-live="polite">
      @if (rejected().length) {
        <p class="k-small error">
          Not a tag (English letters and digits, 2 to 40):
          {{ rejected().join(', ') }}
        </p>
      }
      @if (checked() && !choices().length && !rejected().length) {
        <p class="k-small k-muted">All of these are put already.</p>
      }
      @if (error()) {
        <p
          class="k-small error"
          role="alert"
        >
          {{ error() }}
        </p>
      }
    </div>

    @if (existing().length) {
      <fieldset data-tags="existing">
        <legend>Existing</legend>
        @for (c of existing(); track c.label) {
          <label class="choice">
            <input
              type="checkbox"
              [checked]="c.take !== null"
              (change)="
                take(c, $any($event.target).checked ? c.known!.label : null)
              "
            />
            #{{ c.known!.label }}
            <span class="k-muted k-small">{{ used(c.known!) }}</span>
          </label>
        }
      </fieldset>
    }
    @for (c of similar(); track c.label) {
      <fieldset data-tags="similar">
        <legend>#{{ c.label }} looks like #{{ c.known!.label }}</legend>
        <div class="similar">
          <label class="choice">
            <input
              type="radio"
              [name]="id + c.label"
              [checked]="c.take === c.known!.label"
              (change)="take(c, c.known!.label)"
            />
            Use #{{ c.known!.label }}
          </label>
          <label class="choice">
            <input
              type="radio"
              [name]="id + c.label"
              [checked]="c.take === c.label"
              (change)="take(c, c.label)"
            />
            Make #{{ c.label }}
          </label>
          <label class="choice">
            <input
              type="radio"
              [name]="id + c.label"
              [checked]="c.take === null"
              (change)="take(c, null)"
            />
            Leave out
          </label>
        </div>
      </fieldset>
    }
    @if (fresh().length) {
      <fieldset data-tags="new">
        <legend>New: tick the ones the league needs</legend>
        @for (c of fresh(); track c.label) {
          <label class="choice">
            <input
              type="checkbox"
              [checked]="c.take !== null"
              (change)="take(c, $any($event.target).checked ? c.label : null)"
            />
            #{{ c.label }}
          </label>
        }
      </fieldset>
    }
    @if (choices().length) {
      <div class="k-row">
        <button
          sflBtn
          type="button"
          [disabled]="!taken() || tooMany() || disabled() || saving()"
          (click)="add()"
        >
          {{
            saving()
              ? 'Saving…'
              : 'Add ' + taken() + (taken() === 1 ? ' tag' : ' tags')
          }}
        </button>
        <button
          sflBtn
          variant="ghost"
          type="button"
          [disabled]="saving()"
          (click)="reset()"
        >
          Cancel
        </button>
        @if (tooMany()) {
          <span class="k-small error">Up to {{ max }} tags.</span>
        }
      </div>
    }
  `,
})
export class TagEditorComponent {
  private readonly api = inject(TagsService);

  readonly kind = input.required<Tagged>();
  readonly recordId = input.required<string>();
  readonly tagIds = input<readonly string[]>([]);
  readonly disabled = input(false);
  /** The ids after each save. */
  readonly changed = output<string[]>();

  protected readonly id = `tag-editor-${++editors}`;
  protected readonly max = TAGS_MAX;
  /** Every tag of the league: the names of the ids and what a pasted list is checked against. */
  readonly known = signal<readonly TagDTO[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly text = signal('');
  protected readonly checked = signal(false);
  protected readonly choices = signal<TagChoice[]>([]);
  protected readonly rejected = signal<string[]>([]);

  private readonly ids = linkedSignal(() => this.tagIds());
  protected readonly current = computed(() => {
    const byId = new Map(this.known().map(tag => [tag.id, tag]));
    return this.ids().flatMap(id => byId.get(id) ?? []);
  });
  private readonly labels = computed(() => this.current().map(t => t.label));

  private readonly of = (kind: TagChoice['kind']) =>
    computed(() => this.choices().filter(c => c.kind === kind));
  protected readonly existing = this.of('existing');
  protected readonly similar = this.of('similar');
  protected readonly fresh = this.of('new');
  protected readonly taken = computed(
    () =>
      chosenLabels(this.labels(), this.choices()).length - this.labels().length,
  );
  protected readonly tooMany = computed(
    () => this.labels().length + this.taken() > TAGS_MAX,
  );

  constructor() {
    this.api
      .list()
      .pipe(toResult())
      .subscribe(result => {
        // Without the list the tags put would look removed: nothing is saved then
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.known.set(result.value);
        this.loading.set(false);
      });
  }

  protected used(tag: TagDTO) {
    const n = tag.counts.games + tag.counts.players + tag.counts.media;
    return n === 1 ? 'used once' : `used ${n} times`;
  }

  protected check(event?: Event) {
    // Enter checks, Shift+Enter starts a new line
    if ((event as KeyboardEvent | undefined)?.shiftKey) return;
    event?.preventDefault();
    if (!this.text().trim() || this.loading()) return;
    const { choices, rejected } = tagChoices(
      this.text(),
      this.known(),
      this.labels(),
    );
    this.choices.set(choices);
    this.rejected.set(rejected);
    this.checked.set(true);
  }

  protected take(choice: TagChoice, name: string | null) {
    this.choices.update(list =>
      list.map(c => (c.label === choice.label ? { ...c, take: name } : c)),
    );
  }

  protected add() {
    this.save(chosenLabels(this.labels(), this.choices()), () => this.reset());
  }

  protected remove(tag: TagDTO) {
    this.save(this.labels().filter(label => label !== tag.label));
  }

  protected reset() {
    this.text.set('');
    this.checked.set(false);
    this.choices.set([]);
    this.rejected.set([]);
  }

  private save(labels: string[], done: () => void = () => {}) {
    if (this.saving() || this.loading()) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .put(this.kind(), this.recordId(), labels)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        const saved = new Map(result.value.map(tag => [tag.id, tag]));
        this.known.update(list => [
          ...list.filter(tag => !saved.has(tag.id)),
          ...saved.values(),
        ]);
        this.ids.set([...saved.keys()]);
        this.changed.emit([...saved.keys()]);
        done();
      });
  }
}
