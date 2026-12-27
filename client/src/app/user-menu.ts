import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ThemeSwitchComponent } from '@features/theme-switch';
import { AuthService } from '@shared/auth/auth.service';
import { SHELL_TEXTS } from '@shared/i18n/shell';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { FeatureDirective, PageDirective } from '@shared/ui/kit/feature';
import { IconComponent } from '@shared/ui/kit/icon';
import { AvatarComponent, ButtonDirective } from '@shared/ui/kit/primitives';
import { PersonNameComponent } from '@shared/ui/kit/person-name';
import { RoleBadgeComponent } from '@shared/ui/kit/role-badge';

/**
 * The account of the signed-in person in the header: the avatar (the own photo
 * or what Google said, else the initials) opens a panel with the name, the
 * address, the role and Sign out. A disclosure (WAI-ARIA APG): Escape closes it and
 * the focus goes back to the avatar; a click outside or the focus that leaves closes it.
 */
@Component({
  selector: 'sfl-user-menu',
  imports: [
    PersonNameComponent,
    FeatureDirective,
    PageDirective,
    RouterLink,
    AvatarComponent,
    ButtonDirective,
    IconComponent,
    RoleBadgeComponent,
    ThemeSwitchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'outside($event)',
    '(keydown.escape)': 'close(true)',
    '(focusout)': 'left($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .user-menu__trigger {
      display: inline-flex;
      padding: 0;
      border: 2px solid transparent;
      border-radius: var(--sfl-radius);
      background: none;
      cursor: pointer;
    }
    .user-menu__trigger:hover,
    .user-menu__trigger[aria-expanded='true'] {
      border-color: var(--sfl-accent);
    }
    .user-menu__trigger:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .user-menu__panel {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 30;
      width: 280px;
      max-width: calc(100vw - 24px);
      padding: var(--sfl-gap);
      display: flex;
      flex-direction: column;
      gap: 12px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
    }
    .user-menu__who {
      display: flex;
      gap: 12px;
      align-items: center;
      min-width: 0;
    }
    .user-menu__names {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .user-menu__name {
      font-weight: 700;
      color: var(--sfl-text);
    }
    .user-menu__email {
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .user-menu__actions {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 12px;
      border-top: 1px solid var(--sfl-border);
    }
    .user-menu__actions > * {
      justify-content: flex-start;
      width: 100%;
      border-color: transparent;
    }
    .user-menu__actions > *:hover {
      background: var(--sfl-surface-2);
      text-decoration: none;
    }
  `,
  template: `
    @if (user(); as u) {
      <button
        #trigger
        type="button"
        class="user-menu__trigger"
        aria-controls="user-menu-panel"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="t().account.name + ': ' + fullName()"
        (click)="toggle()"
      >
        <sfl-avatar
          [text]="initials()"
          [src]="photo()"
          [size]="36"
        />
      </button>
      @if (open()) {
        <div
          id="user-menu-panel"
          class="user-menu__panel"
        >
          <div class="user-menu__who">
            <sfl-avatar
              [text]="initials()"
              [src]="photo()"
              [size]="48"
            />
            <div class="user-menu__names">
              <span class="user-menu__name">
                <sfl-person-name
                  [name]="u.name"
                  [surname]="u.surname"
                  [text]="fullName()"
                />
              </span>
              &ngsp;
              @if (u.email) {
                <span
                  class="user-menu__email"
                  [title]="u.email"
                >
                  {{ u.email }}
                </span>
              }
              <sfl-role-badge [roles]="u.roles" />
            </div>
          </div>
          <sfl-theme-switch *sflFeature="'FF_PUBLIC_SHELL_THEME_SWITCH'" />
          <div class="user-menu__actions">
            <a
              *sflPage="'/profile'"
              sflBtn
              variant="ghost"
              routerLink="/profile"
              (click)="close()"
            >
              <sfl-icon name="user" />
              {{ t().account.profile }}
            </a>
            <button
              sflBtn
              variant="ghost"
              type="button"
              (click)="signOut()"
            >
              <sfl-icon name="arrowRight" />
              {{ t().account.signOut }}
            </button>
          </div>
        </div>
      }
    }
  `,
})
export class UserMenuComponent {
  protected readonly t = SHELL_TEXTS;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly trigger =
    viewChild<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly user = this.auth.user;
  protected readonly open = signal(false);

  protected readonly fullName = computed(() => {
    const u = this.user();
    const name = [u?.name, u?.surname].filter(Boolean).join(' ');
    return name || u?.email || this.t().account.name;
  });

  protected readonly initials = computed(() => {
    const u = this.user();
    const letters = [u?.name, u?.surname]
      .filter(Boolean)
      .map(part => part!.trim().charAt(0))
      .join('');
    return (letters || u?.email?.charAt(0) || '?').toUpperCase();
  });

  /** The own photo first, then what Google said at the last sign-in. */
  protected readonly photo = computed(() => {
    const u = this.user();
    return (
      u?.avatar ||
      u?.identities?.find(i => i.provider === 'google' && i.picture)?.picture ||
      null
    );
  });

  protected toggle() {
    this.open.update(open => !open);
  }

  protected close(focus = false) {
    if (!this.open()) return;
    this.open.set(false);
    if (focus) this.trigger()?.nativeElement.focus();
  }

  protected left(event: FocusEvent) {
    const to = event.relatedTarget as Node | null;
    if (to && !this.host.nativeElement.contains(to)) this.close();
  }

  protected outside(event: Event) {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  protected signOut() {
    this.open.set(false);
    this.auth.signOut().subscribe(done => {
      if (done) this.router.navigate(['/']);
    });
  }
}
