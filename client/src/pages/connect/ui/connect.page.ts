import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';

/** DUMMY (FF_PUBLIC_CONNECT_PAGES): landing, login, expired, done: one component with a step switch. Token check is S8.13. */
import { PlayerHeaderComponent } from '@entities/player';
@Component({
  selector: 'sfl-connect-page',
  imports: [PlayerHeaderComponent, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_PUBLIC_CONNECT_PAGES'"
      style="max-width:520px"
    >
      <sfl-segmented
        label="Demo step (dummy)"
        [options]="steps"
        [value]="step()"
        (changed)="step.set($event)"
      />
      @switch (step()) {
        @case ('Landing') {
          <sfl-card
            flag="FF_PUBLIC_CONNECT_PAGES"
            title="Link your account"
          >
            <sfl-player-header
              name="Lynx"
              [accent]="true"
            >
              <span
                class="k-eyebrow"
                header-eyebrow
              >
                This is your player
              </span>
              № 7 · Midfielder · 79 days
            </sfl-player-header>
            <button
              sflBtn
              type="button"
              (click)="step.set('Done')"
            >
              Continue with Google
            </button>
            <p class="k-hint">
              The link works for 23 h 41 min and only once. Not you? Do not sign
              in and tell the admin.
            </p>
          </sfl-card>
        }
        @case ('Expired') {
          <sfl-card
            flag="FF_PUBLIC_CONNECT_PAGES"
            title="This link has expired"
          >
            <p>
              Links work for one day and only once. Ask the admin to send you a
              new one. Nothing was connected.
            </p>
            <a
              sflBtn
              routerLink="/home"
            >
              Go to the site
            </a>
          </sfl-card>
        }
        @default {
          <sfl-card
            flag="FF_PUBLIC_CONNECT_PAGES"
            title="You are connected, Lynx"
          >
            <ul class="k-small">
              <li>Vote on the new rules and suggest your own.</li>
              <li>Add your birthday, photo and position in the profile.</li>
              <li>Get a reminder before the draft, if you are a captain.</li>
            </ul>
            <div class="k-row">
              <a
                *sflPage="'/profile'"
                sflBtn
                routerLink="/profile"
              >
                Open my profile
              </a>
              <a
                *sflPage="'/players/lynx'"
                sflBtn
                variant="ghost"
                routerLink="/players/lynx"
              >
                My player page
              </a>
            </div>
          </sfl-card>
        }
      }
    </div>
  `,
})
export class ConnectPageComponent {
  protected readonly steps = ['Landing', 'Expired', 'Done'];
  protected readonly step = signal('Landing');
}
