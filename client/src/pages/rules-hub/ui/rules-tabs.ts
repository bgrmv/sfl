import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { RULES_TABS } from '@shared/config/rules-section';
import { FeatureService, isPageOn, PageLinkPipe } from '@shared/ui/kit';

@Component({
  selector: 'sfl-rules-tabs',
  imports: [PageLinkPipe, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 24px;
      border-bottom: 1px solid var(--sfl-border);
    }
    a {
      padding: 10px 2px 8px;
      border-bottom: 3px solid transparent;
      margin-bottom: -1px;
      color: var(--sfl-muted);
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h3);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      text-decoration: none;
    }
    a:hover {
      color: var(--sfl-text);
    }
    a:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    a.active {
      color: var(--sfl-text);
      border-bottom-color: var(--sfl-accent);
    }
  `,
  template: `
    <nav aria-label="Rules">
      @for (t of tabs(); track t.href) {
        <a
          [routerLink]="t.href | sflPage"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
          [attr.data-tab]="t.href"
        >
          {{ t.label }}
        </a>
      }
    </nav>
  `,
})
export class RulesTabsComponent {
  private readonly features = inject(FeatureService);
  protected readonly tabs = computed(() =>
    RULES_TABS.filter(t => isPageOn(this.features, t.href)),
  );
}
