import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RELEASES } from '@shared/dummy';
import { KIT } from '@shared/ui/kit';

/** DUMMY (FF_ADMIN_PAGE_RELEASES): technical releases (S10.51). */
@Component({
  selector: 'sfl-admin-releases-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_RELEASES'"
    >
      <sfl-page-head
        title="Releases"
        lead="Technical notes of every release: commits, pull requests, migrations. The short version for visitors is the public “Release notes”."
      >
        <a
          sflBtn
          variant="ghost"
          href="/releases"
        >
          Public page
        </a>
        <button
          sflBtn
          type="button"
          (click)="draft.set(!draft())"
        >
          Draft a new release
        </button>
      </sfl-page-head>
      @if (draft()) {
        <sfl-card
          flag="FF_ADMIN_PAGE_RELEASES"
          title="Draft a new release"
        >
          <div class="k-field">
            <label for="rt">Title</label>
            <input
              id="rt"
              class="k-input"
              value="Compare players and captains"
            />
          </div>
          <div class="k-field">
            <label for="rb">Release notes (Markdown)</label>
            <textarea
              id="rb"
              class="k-textarea"
            >
## What’s Changed&#10;- feat: compare two players (S10.7)</textarea>
          </div>
          <div class="k-row">
            <button
              sflBtn
              variant="ghost"
              type="button"
            >
              ✨ Generate release notes
            </button>
            <button
              sflBtn
              type="button"
            >
              Publish release
            </button>
            <button
              sflBtn
              variant="ghost"
              type="button"
            >
              Save draft
            </button>
          </div>
          <p class="k-hint">
            Publishing creates the tag on main and cannot be undone; a mistake
            is fixed by the next release.
          </p>
        </sfl-card>
      }
      @for (r of releases; track r.v; let i = $index) {
        <sfl-card
          flag="FF_ADMIN_PAGE_RELEASES"
          [title]="'v' + r.v"
        >
          <div class="k-row">
            <sfl-badge [tone]="i === 0 ? 'accent' : 'muted'">
              {{ i === 0 ? 'Latest' : 'Deployed' }}
            </sfl-badge>
            <span class="k-muted k-small">
              {{ r.d }} · {{ r.n }} commits · main · a3f9c21
            </span>
          </div>
          <b>{{ r.t }}</b>
          <ul class="k-small">
            <li>feat(client): compare two scoring systems (S10.45)</li>
            <li>fix(server): recalculation of a revoked game (S3.14)</li>
          </ul>
          <div class="k-row">
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
            >
              Edit
            </button>
            <button
              sflBtn
              size="sm"
              variant="danger"
              type="button"
            >
              Delete
            </button>
          </div>
        </sfl-card>
      }
    </div>
  `,
})
export class AdminReleasesPageComponent {
  protected readonly releases = RELEASES;
  protected readonly draft = signal(false);
}
