import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { hintAdds, nameHint } from '@sfl/domain';
import { FeatureService } from './feature';
import { NAME_VIEW, PersonDirectory } from './person-directory';
import { TopLayerDirective } from './top-layer';

let next = 0;

/** What has the focus and the press of a name inside it; a picture has none, but no tab stop too. */
const PRESSED = 'a, button, [role="option"], [data-press]';
const OWNERS = `${PRESSED}, [role="img"]`;

/**
 * The one way to show a person (S10.95, S10.154): a dotted line under the name (a link has
 * its own, solid) and the hint
 * `Ivan «Vanya» Petrov`, the nickname in gold. A hint that would only repeat the visible text
 * is not there, and the line neither (S10.244). The visible text is `text`, by default
 * `Ivan Petrov`; what is projected instead goes to `text` too. A player is given by the id, `[of]`: who he is comes from
 * `PersonDirectory`, and `NAME_VIEW` says whether a hidden surname is told. An account without a
 * player gives its parts.
 *
 * Hover, focus or a tap shows the hint, Escape, a second tap or a scroll hides it. Inside a link
 * or a button the name is not a tab stop: the hint opens with the focus of that link, and a tap
 * does what the link does. The hint is in the top layer, so a table that scrolls does not cut it
 * and the next row does not cover it (S10.176).
 */
@Component({
  selector: 'sfl-person-name',
  imports: [TopLayerDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(pointerenter)': 'enter($event)',
    '(pointerleave)': 'hover.set(false)',
    '(focusin)': 'show("focus")',
    '(focusout)': 'focused.set(false); pinned.set(false)',
    '(keydown.escape)': 'escape($event)',
    '(click)': 'toggle()',
  },
  styles: `
    :host {
      position: relative;
      display: inline;
    }
    .who {
      border-radius: var(--sfl-radius);
    }
    .who.has-tip {
      cursor: help;
      text-decoration: underline dotted
        color-mix(in srgb, var(--sfl-text) 45%, transparent);
      text-underline-offset: 3px;
    }
    /* The line of a link is the link's own: solid, not dotted (S10.245) */
    :host-context(a[href]) .who.has-tip {
      cursor: inherit;
      text-decoration: none;
    }
    .who:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    /* The transparent top padding bridges the gap: the pointer can move onto the tip */
    .tip {
      position: fixed;
      inset: auto;
      z-index: 1000;
      margin: 0;
      padding: 6px 0 0;
      border: 0;
      background: none;
      overflow: visible;
      transform: translateX(-50%);
      width: max-content;
      max-width: min(320px, 90vw);
      pointer-events: auto;
    }
    .box {
      display: block;
      padding: 8px 12px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      border: 1px solid var(--sfl-border);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
      color: var(--sfl-text);
      font-size: var(--sfl-fs-sm);
      font-weight: 500;
      line-height: 1.4;
      letter-spacing: 0;
      text-transform: none;
      text-align: center;
      white-space: normal;
    }
    .nick {
      color: var(--sfl-gold);
      font-weight: 700;
    }
    .q {
      color: color-mix(in srgb, var(--sfl-gold) 70%, transparent);
    }
  `,
  template: `
    <span
      class="who"
      [class.has-tip]="hasTip()"
      [attr.tabindex]="hasTip() && !owner() ? 0 : null"
      [attr.aria-describedby]="open() ? id : null"
    >
      <ng-content>{{ text() || plain() }}</ng-content>
    </span>
    @if (open()) {
      <span
        sflTopLayer
        class="tip"
        role="tooltip"
        [id]="id"
        [style.top.px]="at().top"
        [style.left.px]="at().left"
        (moved)="close()"
      >
        <span class="box">
          @if (hint().name) {
            {{ hint().name }}
          }
          @if (hint().nickname) {
            <span class="q">«</span>
            <b class="nick">{{ hint().nickname }}</b>
            <span class="q">»</span>
          }
          @if (hint().surname) {
            {{ hint().surname }}
          }
        </span>
      </span>
    }
  `,
})
export class PersonNameComponent {
  /** The id of a player. */
  readonly of = input<string | null>();
  readonly name = input<string | null>();
  readonly nickname = input<string | null>();
  readonly surname = input<string | null>();
  /** What is written on the page, when it is not the name of the hint: `Ivan Petrov #7` */
  readonly text = input<string | null>();

  private readonly features = inject(FeatureService);
  private readonly people = inject(PersonDirectory);
  private readonly view = inject(NAME_VIEW);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `sfl-person-name-${++next}`;
  protected readonly hover = signal(false);
  protected readonly focused = signal(false);
  protected readonly pinned = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly at = signal({ top: 0, left: 0 });
  /** The link or the button around the name: it has the focus and the press. */
  protected readonly owner = signal<HTMLElement | null>(null);

  protected readonly hint = computed(() => {
    const id = this.of();
    const known = this.people.find(id);
    if (known || id) return nameHint(known ?? {}, this.view);
    return nameHint(
      {
        name: this.name(),
        nickname: this.nickname(),
        surname: this.surname(),
      },
      'staff',
    );
  });
  protected readonly plain = computed(() =>
    [this.hint().name, this.hint().surname].filter(Boolean).join(' '),
  );
  protected readonly hasTip = computed(
    () =>
      this.features.isOn('FF_PUBLIC_DESIGN_PERSON_NAME_TIP') &&
      hintAdds(this.hint(), this.text() || this.plain()),
  );
  protected readonly open = computed(
    () =>
      this.hasTip() &&
      !this.dismissed() &&
      (this.pinned() || this.hover() || this.focused()),
  );

  constructor() {
    const listeners = new AbortController();
    inject(DestroyRef).onDestroy(() => listeners.abort());
    afterNextRender(() => {
      const owner =
        this.host.nativeElement.parentElement?.closest<HTMLElement>(OWNERS);
      if (!owner) return;
      this.owner.set(owner);
      const { signal } = listeners;
      owner.addEventListener('focus', () => this.ownerFocused(owner), {
        signal,
      });
      owner.addEventListener('blur', () => this.focused.set(false), { signal });
      owner.addEventListener(
        'keydown',
        e => {
          if (e.key === 'Escape') this.escape(e);
        },
        { signal },
      );
    });
    effect(onCleanup => {
      const owner = this.owner();
      if (!owner || !this.open() || !this.focused()) return;
      owner.setAttribute('aria-describedby', this.id);
      onCleanup(() => owner.removeAttribute('aria-describedby'));
    });
  }

  /** From the keyboard only, and only for the one name of the link. */
  private ownerFocused(owner: HTMLElement) {
    if (
      owner.matches(':focus-visible') &&
      owner.querySelectorAll('sfl-person-name').length === 1
    )
      this.show('focus');
  }

  /** A finger does not hover: its tap is `toggle`, or the press of the link. */
  protected enter(event: Event) {
    if ((event as PointerEvent).pointerType !== 'touch') this.show('hover');
  }

  protected show(how: 'hover' | 'focus') {
    if (!this.hasTip()) return;
    this.place();
    this.dismissed.set(false);
    (how === 'hover' ? this.hover : this.focused).set(true);
  }

  protected toggle() {
    if (!this.hasTip() || this.owner()?.matches(PRESSED)) return;
    this.place();
    const pin = !this.pinned();
    this.pinned.set(pin);
    this.dismissed.set(!pin);
  }

  /** Escape hides an open tip and goes no further: a menu around it stays open. */
  protected escape(event: Event) {
    if (!this.open()) return;
    event.stopPropagation();
    this.close();
  }

  protected close() {
    this.pinned.set(false);
    this.dismissed.set(true);
  }

  /** Under the name, centred, kept inside the viewport. */
  private place() {
    const r = this.host.nativeElement.getBoundingClientRect();
    const vw = globalThis.innerWidth || 0;
    const half = Math.min(160, vw * 0.45);
    const centre = r.left + r.width / 2;
    const left = vw
      ? Math.min(Math.max(centre, half + 8), vw - half - 8)
      : centre;
    this.at.set({ top: r.bottom, left });
  }
}
