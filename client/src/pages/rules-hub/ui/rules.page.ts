import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  DOCUMENT,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import { CODEX, CODEX_META, searchCodex } from '../model/codex';
import { RulesTabsComponent } from './rules-tabs';

/** The codex of the league (FF_PUBLIC_RULES_PAGE): the owner's text for S26/27, searchable. */
@Component({
  selector: 'sfl-rules-page',
  imports: [RouterLink, RulesTabsComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    article + article {
      margin-top: 12px;
    }
    .block + .block {
      margin-top: 16px;
    }
    .block-head {
      margin: 0 0 8px;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-sm);
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .rule {
      display: grid;
      grid-template-columns: 44px 1fr;
      gap: 8px;
      margin: 0;
    }
    .no {
      font-family: var(--sfl-font-head);
      color: var(--sfl-accent);
      font-variant-numeric: tabular-nums;
    }
    .rule h3 {
      margin: 0 0 2px;
      font-size: var(--sfl-fs-body);
    }
    .rule p {
      margin: 0;
    }
    .lead {
      margin: 0 0 12px;
    }
    .principle {
      border-left: 4px solid var(--sfl-accent);
      padding-left: 12px;
    }
    .more {
      display: inline-block;
      margin-top: 12px;
    }
    .motto {
      margin: 12px 0 0;
      font-style: italic;
      color: var(--sfl-muted);
    }
    /* The contents stay in view while the codex scrolls; below the sticky header of the site */
    .toc-card {
      position: sticky;
      top: calc(var(--sfl-shell-top, 64px) + 16px);
      align-self: start;
      max-height: calc(100vh - var(--sfl-shell-top, 64px) - 32px);
      overflow-y: auto;
    }
    @media (max-width: 860px) {
      .toc-card {
        position: static;
        max-height: none;
      }
    }
    .toc {
      padding: 2px 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .toc:hover {
      color: var(--sfl-accent);
    }
    .toc:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
  `,
  template: `
    <div
      class="k-page"
      lang="ru"
      *sflFeature="'FF_PUBLIC_RULES_PAGE'"
    >
      <sfl-rules-tabs />
      <sfl-page-head
        title="Codex"
        [lead]="meta.league + ' · ' + meta.name + ' · ' + meta.edition"
      >
        <a
          *sflPage="'/suggest'"
          sflBtn
          routerLink="/suggest"
        >
          Предложить изменение
        </a>
      </sfl-page-head>
      <div class="k-field">
        <label
          for="rs"
          class="k-visually-hidden"
        >
          Поиск по правилам
        </label>
        <input
          id="rs"
          class="k-input"
          type="search"
          data-testid="codex-search"
          placeholder="Поиск по правилам: «пенальти», «головой», «капитан»…"
          [value]="query()"
          (input)="query.set($any($event.target).value)"
        />
      </div>
      <div class="k-grid-2">
        <div
          class="k-col"
          style="gap:var(--sfl-gap)"
        >
          @for (s of sections(); track s.n) {
            <sfl-card
              flag="FF_PUBLIC_RULES_PAGE"
              [id]="'s' + s.n"
              [title]="s.n + '. ' + s.title"
              [attr.data-section]="s.n"
            >
              <div [class.principle]="s.principle">
                @if (s.lead) {
                  <p class="lead k-prose">{{ s.lead }}</p>
                }
                @for (b of s.blocks; track $index) {
                  <div class="block">
                    @if (b.heading) {
                      <h3 class="block-head">{{ b.heading }}</h3>
                    }
                    @for (i of b.items; track i.no) {
                      <article
                        class="rule"
                        [id]="'r' + i.no"
                        [attr.data-rule]="i.no"
                      >
                        <span class="no">{{ i.no }}</span>
                        <div>
                          @if (i.title) {
                            <h3>{{ i.title }}</h3>
                          }
                          <p class="k-prose">{{ i.text }}</p>
                        </div>
                      </article>
                    }
                  </div>
                }
              </div>
              @if (s.more) {
                <a
                  class="k-link more k-small"
                  [routerLink]="s.more.href"
                  *sflPage="s.more.href"
                >
                  {{ s.more.label }} →
                </a>
              }
            </sfl-card>
          } @empty {
            <p
              class="k-muted"
              data-testid="codex-empty"
            >
              Ничего не нашлось по «{{ query() }}».
            </p>
          }
        </div>
        <sfl-card
          title="Содержание"
          class="toc-card"
          data-testid="codex-contents"
        >
          <ol class="k-list contents">
            @for (s of all; track s.n) {
              <li>
                <button
                  type="button"
                  class="toc"
                  (click)="jump(s.n)"
                >
                  <span class="k-head">{{ s.n }}</span>
                  {{ s.title }}
                </button>
              </li>
            }
          </ol>
          <p class="motto">{{ meta.motto }}</p>
        </sfl-card>
      </div>
    </div>
  `,
})
export class RulesPageComponent {
  protected readonly meta = CODEX_META;
  protected readonly all = CODEX;
  protected readonly query = signal('');
  protected readonly sections = computed(() => searchCodex(this.query()));
  private readonly document = inject(DOCUMENT);

  /** The contents jump to a section: the search is cleared, else the section may be hidden. */
  protected jump(n: number) {
    this.query.set('');
    queueMicrotask(() =>
      this.document
        .getElementById('s' + n)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  }
}
