import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { initials } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import type { Figure } from '../model/player-summary';
import { PLAYER_PAGE_TEXTS } from '../i18n';

/**
 * Who he is and how he plays (S10.192): the photo or the shirt with his number, the last games and
 * three numbers. A black board in both themes. The default slot takes marks after the facts.
 */
@Component({
  selector: 'sfl-player-top',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-theme': 'dark' },
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 24px 28px;
      padding: 24px;
      background: var(--sfl-bg);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
    }
    .who {
      display: flex;
      align-items: center;
      gap: 24px;
      flex: 1 1 380px;
      min-width: 0;
    }
    .shirt {
      display: grid;
      place-items: center;
      flex: none;
      width: 176px;
      height: 176px;
      position: relative;
      background: var(--sfl-surface-2);
      border-radius: var(--sfl-radius);
    }
    .shirt sfl-memorial-ribbon {
      position: absolute;
      right: -7px;
      bottom: -7px;
      margin: 0;
      padding: 1px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
    }
    .name {
      display: grid;
      gap: 8px;
      min-width: 0;
    }
    .role {
      font-size: var(--sfl-fs-xs);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    h1 {
      margin: 0;
      font-size: clamp(34px, 5vw, 60px);
      line-height: 1.05;
      overflow-wrap: anywhere;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      color: var(--sfl-muted);
    }
    dl {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      flex: 1 1 480px;
      margin: 0;
    }
    dl div {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-inline: 20px 8px;
      border-left: 1px solid var(--sfl-border);
    }
    dt {
      order: 1;
      font-size: var(--sfl-fs-xs);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    dd {
      margin: 0;
    }
    .value {
      font: 600 48px/1.1 var(--sfl-font-head);
      white-space: nowrap;
    }
    div:first-child > .value {
      color: var(--sfl-accent);
    }
    .note {
      order: 2;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
    }
    @media (max-width: 720px) {
      :host {
        padding: 16px;
        gap: 16px;
      }
      .who {
        flex-basis: 100%;
        gap: 16px;
      }
      .shirt {
        width: 104px;
        height: 104px;
      }
      .shirt sfl-shirt {
        zoom: 0.6;
      }
      .who sfl-avatar {
        width: 104px !important;
        height: 104px !important;
      }
      dl {
        flex-basis: 100%;
        padding-top: 14px;
        border-top: 1px solid var(--sfl-border);
      }
      dl div {
        padding-inline: 0 8px;
        border-left: 0;
      }
      .value {
        font-size: 32px;
      }
      dt {
        letter-spacing: 0.04em;
      }
    }
  `,
  template: `
    <div class="who">
      @if (src() || !number()) {
        <sfl-avatar
          [text]="ini()"
          [size]="176"
          [src]="src()"
          [deceased]="deceased()"
        />
      } @else {
        <span class="shirt">
          <sfl-shirt
            color="var(--sfl-team-yellow)"
            [number]="number()"
            [captain]="captain()"
            [size]="136"
          />
          @if (deceased()) {
            <sfl-memorial-ribbon [size]="32" />
          }
        </span>
      }
      <div class="name">
        @if (role()) {
          <span class="role">{{ role() }}</span>
        }
        <h1>
          <sfl-person-name
            [of]="person()"
            [text]="name()"
          />
        </h1>
        <div class="facts">
          <span>{{ facts() }}</span>
          <ng-content />
        </div>
        @if (form()) {
          <div class="facts">
            <span class="k-small">{{ t().last }}</span>
            <sfl-form-dots
              [form]="form()"
              [injured]="formInjured()"
            />
          </div>
        }
      </div>
    </div>
    @if (figures().length) {
      <dl>
        @for (f of figures(); track f.label) {
          <div>
            <dt>{{ f.label }}</dt>
            <dd class="value">{{ f.value }}</dd>
            <dd class="note">{{ f.note }}</dd>
          </div>
        }
      </dl>
    }
  `,
})
export class PlayerTopComponent {
  readonly name = input.required<string>();
  /** The id of the player, for the hint at the name. */
  readonly person = input<string | null>(null);
  /** Of the name and the surname (S13.10); without them, of the name shown. */
  readonly letters = input('');
  readonly number = input<number | null | undefined>(null);
  readonly src = input<string | null>(null);
  readonly deceased = input(false);
  readonly captain = input(false);
  readonly role = input('');
  readonly facts = input('');
  readonly form = input('');
  readonly formInjured = input<readonly number[]>([]);
  readonly figures = input<readonly Figure[]>([]);
  protected readonly t = PLAYER_PAGE_TEXTS;
  protected readonly ini = computed(
    () => this.letters() || initials(this.name()),
  );
}
