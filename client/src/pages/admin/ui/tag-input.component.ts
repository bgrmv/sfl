import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { matchTags, parseTagList, tagSlug } from '@sfl/domain';
import { TAGS_MAX, type TagDTO } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';

const SHOWN = 8;
let inputs = 0;

/**
 * Tags as chips with a field that prompts the tags of the league (S15.27): Enter puts what is typed,
 * a new name makes a tag; the arrows and the mouse choose from the list. ARIA combobox (APG, list
 * autocomplete with manual selection). It saves nothing itself.
 */
@Component({
  selector: 'sfl-tag-input',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding-left: 12px;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .chip button {
      border-color: transparent;
    }
    .box {
      position: relative;
    }
    .box .k-input {
      width: 100%;
      box-sizing: border-box;
    }
    .list {
      position: absolute;
      z-index: 20;
      top: calc(100% + 4px);
      right: 0;
      left: 0;
      max-height: min(300px, 40dvh);
      overflow: auto;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 36px;
      padding: 0 12px 0 9px;
      border-left: 3px solid transparent;
      cursor: pointer;
    }
    .opt.active {
      border-left-color: var(--sfl-accent);
      background: var(--sfl-surface-2);
    }
    @media (hover: hover) {
      .opt:hover {
        background: var(--sfl-surface-2);
      }
    }
    @media (pointer: coarse) {
      .opt {
        min-height: var(--sfl-target);
      }
    }
    .error {
      color: var(--sfl-neg);
    }
  `,
  template: `
    <label
      class="k-label"
      [for]="id"
    >
      {{ label() }}
    </label>
    @if (labels().length) {
      <ul
        class="chips"
        [attr.aria-label]="label()"
      >
        @for (tag of labels(); track tag) {
          <li class="chip">
            #{{ tag }}
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-label]="'Remove the tag ' + tag"
              [disabled]="disabled()"
              (click)="remove(tag)"
            >
              ×
            </button>
          </li>
        }
      </ul>
    }
    <div class="box">
      <input
        class="k-input"
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="none"
        placeholder="Type a tag and press Enter"
        aria-autocomplete="list"
        [id]="id"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="id + '-list'"
        [attr.aria-activedescendant]="
          open() && cursor() >= 0 ? id + '-' + cursor() : null
        "
        [attr.aria-describedby]="problem() ? id + '-problem' : null"
        [disabled]="disabled()"
        [value]="text()"
        (focus)="focused.set(true)"
        (blur)="focused.set(false); cursor.set(-1)"
        (click)="focused.set(true)"
        (input)="typed($any($event.target).value)"
        (keydown)="key($event)"
      />
      @if (open()) {
        <div
          class="list"
          role="listbox"
          [id]="id + '-list'"
          [attr.aria-label]="label()"
          (mousedown)="$event.preventDefault()"
        >
          @for (o of options(); track o.label; let i = $index) {
            <div
              class="opt"
              role="option"
              tabindex="-1"
              [id]="id + '-' + i"
              [class.active]="i === cursor()"
              [attr.aria-selected]="i === cursor()"
              (click)="put(o.label)"
              (keydown.enter)="put(o.label)"
            >
              <span>#{{ o.label }}</span>
              <span class="k-muted k-small">{{ o.note }}</span>
            </div>
          }
        </div>
      }
    </div>
    @if (problem()) {
      <span
        class="k-small error"
        role="alert"
        [id]="id + '-problem'"
      >
        {{ problem() }}
      </span>
    }
  `,
})
export class TagInputComponent {
  readonly label = input('Tags');
  /** Every tag of the league. */
  readonly known = input<readonly TagDTO[]>([]);
  readonly labels = input<readonly string[]>([]);
  readonly disabled = input(false);
  /** The whole list after a tag is put or removed. */
  readonly labelsChange = output<string[]>();

  protected readonly id = `tag-input-${++inputs}`;
  protected readonly text = signal('');
  protected readonly problem = signal('');
  protected readonly focused = signal(false);
  protected readonly cursor = signal(-1);

  /** The most used first; what is typed is found anywhere in the name; a slip finds the likely tag. */
  protected readonly options = computed(() => {
    const put = new Set(this.labels().map(tagSlug));
    const free = this.known().filter(tag => !put.has(tagSlug(tag.label)));
    const wanted = tagSlug(this.text());
    const near = new Set(
      matchTags(parseTagList(this.text()).labels, free)
        .filter(m => m.kind !== 'new')
        .map(m => m.known),
    );
    const found = free
      .filter(tag => tagSlug(tag.label).includes(wanted) || near.has(tag))
      .sort((a, b) => used(b) - used(a) || a.label.localeCompare(b.label))
      .slice(0, SHOWN)
      .map(tag => ({ label: tag.label, note: `used ${used(tag)}×` }));
    const { labels } = parseTagList(this.text());
    const fresh = labels.filter(
      label =>
        !put.has(tagSlug(label)) &&
        matchTags([label], this.known())[0].kind !== 'existing',
    );
    return [...found, ...fresh.map(label => ({ label, note: 'new: Enter' }))];
  });
  protected readonly open = computed(
    () => this.focused() && !this.disabled() && this.options().length > 0,
  );

  protected typed(text: string) {
    this.text.set(text);
    this.problem.set('');
    this.cursor.set(-1);
    this.focused.set(true);
  }

  protected key(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.focused.set(true);
      const n = this.options().length;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      // From the field itself up goes to the last one
      const from = this.cursor() < 0 && step < 0 ? 0 : this.cursor();
      if (n) this.cursor.set((from + step + n) % n);
    } else if (event.key === 'Escape' && this.open()) {
      // Closes the list only, a dialog around stays
      event.preventDefault();
      event.stopPropagation();
      this.focused.set(false);
      this.cursor.set(-1);
    } else if (
      (event.key === 'Enter' || event.key === ',') &&
      !event.isComposing
    ) {
      event.preventDefault();
      this.put(this.options()[this.cursor()]?.label ?? this.text());
    }
  }

  /** One name or a list by commas, as it is pasted. */
  protected put(text: string) {
    const { labels, rejected } = parseTagList(text);
    if (rejected.length) {
      return this.problem.set(
        `Not a tag (English letters and digits, 2 to 40): ${rejected.join(', ')}`,
      );
    }
    const old = this.labels();
    const names = matchTags(labels, this.known()).map(m =>
      m.kind === 'existing' ? m.known!.label : m.label,
    );
    const all = [
      ...new Map([...old, ...names].map(n => [tagSlug(n), n])).values(),
    ];
    if (all.length > TAGS_MAX) {
      return this.problem.set(`Up to ${TAGS_MAX} tags`);
    }
    this.typed('');
    if (all.length > old.length) this.labelsChange.emit(all);
  }

  protected remove(label: string) {
    this.labelsChange.emit(this.labels().filter(x => x !== label));
  }
}

const used = ({ counts }: TagDTO) =>
  counts.games + counts.players + counts.media;
