import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageLinkPipe } from '@shared/ui/kit';
import type { TagDTO } from '@sfl/schemas';

/** The tags of a game or a player in a row, each a link to everything with the tag. */
@Component({
  selector: 'sfl-tag-chips',
  imports: [PageLinkPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: inline-flex;
      align-items: center;
      min-height: var(--sfl-target);
      padding: 0 12px;
      border: 1px solid color-mix(in srgb, var(--sfl-muted) 65%, var(--sfl-bg));
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      color: var(--sfl-text);
      font-family: var(--sfl-font-head);
      font-weight: 600;
      text-decoration: none;
      overflow-wrap: anywhere;
    }
    a:hover {
      border-color: var(--sfl-accent);
    }
    a:focus-visible {
      outline: 3px solid var(--sfl-text);
      outline-offset: 2px;
    }
  `,
  template: `
    <ul aria-label="Tags">
      @for (tag of tags(); track tag.id) {
        <li>
          <a [routerLink]="['/tags', tag.slug] | sflPage">#{{ tag.label }}</a>
        </li>
      }
    </ul>
  `,
})
export class TagChipsComponent {
  readonly tags = input.required<readonly TagDTO[]>();
}
