import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  countOf,
  shownTags,
  TAG_KINDS,
  tagSize,
  TagsService,
  type TagKind,
} from '@entities/tag';
import type { TagDTO } from '@sfl/schemas';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';

/**
 * The map of the tags (S14.5, board TagMapA): every tag is a chip, the more used the larger, the
 * number written too, so the size is never the only sign.
 */
@Component({
  selector: 'sfl-tag-map-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tools {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--sfl-gap) var(--sfl-gap-lg);
    }
    .find {
      flex: 1 1 260px;
    }
    .kinds {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      max-width: 100%;
    }
    .chip {
      --h: 40px;
      --pad: 12px;
      display: inline-flex;
      align-items: stretch;
      max-width: 100%;
      min-height: var(--h);
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--sfl-muted) 65%, var(--sfl-bg));
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-body) / 1.15 var(--sfl-font-head);
      text-decoration: none;
    }
    .s2 {
      --h: 44px;
      --pad: 14px;
      font-size: 18px;
    }
    .s3 {
      --h: 54px;
      --pad: 16px;
      font-size: var(--sfl-fs-h2);
    }
    .s4 {
      --h: 68px;
      --pad: 20px;
      font-size: var(--sfl-fs-h1-compact);
    }
    .chip:hover {
      border-color: var(--sfl-accent);
    }
    .chip:focus-visible {
      outline: 3px solid var(--sfl-text);
      outline-offset: 2px;
    }
    .chip > span {
      display: flex;
      align-items: center;
      min-width: 0;
      padding: 4px var(--pad);
      overflow-wrap: anywhere;
    }
    .chip > .n {
      flex: none;
      justify-content: center;
      min-width: var(--h);
      box-sizing: border-box;
      padding: 0 8px;
      background: var(--sfl-score-bg);
      color: var(--sfl-accent);
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="Tags"
        lead="One word for what the games, the players and the photos have in common. Open a tag to see all of it."
      />
      <div class="tools">
        <div class="k-field find">
          <label for="tag-find">Find a tag</label>
          <input
            id="tag-find"
            class="k-input"
            type="search"
            autocomplete="off"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
        <div
          class="kinds"
          role="group"
          aria-label="Count by"
        >
          @for (k of kinds; track k) {
            <button
              sflBtn
              type="button"
              [variant]="by() === k ? 'primary' : 'ghost'"
              [attr.aria-pressed]="by() === k"
              (click)="by.set(k)"
            >
              {{ k }}
            </button>
          }
        </div>
      </div>

      @switch (state()) {
        @case ('loading') {
          <sfl-state kind="loading" />
        }
        @case ('error') {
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
        }
        @default {
          @if (chips().length) {
            <ul>
              @for (c of chips(); track c.tag.id) {
                <li>
                  <a
                    [class]="'chip s' + c.size"
                    [routerLink]="['/tags', c.tag.slug] | sflPage"
                    [attr.aria-label]="c.label"
                  >
                    <span>#{{ c.tag.label }}</span>
                    <span
                      class="n"
                      data-theme="dark"
                    >
                      {{ c.count }}
                    </span>
                  </a>
                </li>
              }
            </ul>
          } @else if (tags().length) {
            <sfl-state
              title="No tag found"
              text="Try another word or count by All."
            />
          } @else {
            <sfl-state
              title="No tags yet"
              text="Tags appear here with the first tagged game."
            />
          }
        }
      }
      <p
        class="k-visually-hidden"
        role="status"
      >
        {{ state() === 'ready' ? chips().length + ' tags shown' : '' }}
      </p>
    </div>
  `,
})
export class TagMapPageComponent {
  private readonly api = inject(TagsService);

  protected readonly kinds = TAG_KINDS;
  protected readonly tags = signal<readonly TagDTO[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly query = signal('');
  protected readonly by = signal<TagKind>('All');

  protected readonly chips = computed(() => {
    const by = this.by();
    const shown = shownTags(this.tags(), this.query(), by);
    const max = Math.max(0, ...shown.map(tag => countOf(tag, by)));
    return shown.map(tag => {
      const count = countOf(tag, by);
      const { games, players, media } = tag.counts;
      return {
        tag,
        count,
        size: tagSize(count, max),
        label: `${tag.label}: ${games} games, ${players} players, ${media} photos`,
      };
    });
  });

  constructor() {
    this.load();
  }

  protected load() {
    this.state.set('loading');
    this.api
      .list()
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return this.state.set('error');
        this.tags.set(result.value);
        this.state.set('ready');
      });
  }
}
