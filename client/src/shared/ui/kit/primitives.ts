import { pictureSource } from './picture-url';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FeatureKey } from '@shared/config/feature-flags';
import { FeatureService, PageDirective } from './feature';
import { IconComponent } from './icon';
import { MemorialRibbonComponent } from './memorial-ribbon';
import { MetricHintComponent } from './metric-hint';
import { type MetricKey } from '@shared/config/metric-catalog';
import { type NamedPerson, PeopleTextComponent } from './people-text';
import { PersonNameComponent } from './person-name';
import { TeamNameComponent } from './team-name';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';

/**
 * `<button sflBtn variant="ghost" size="sm">`. Primary (accent) is the main action, secondary
 * (the link colour) the next one, ghost a quiet one, danger a loss.
 */
@Directive({
  selector: '[sflBtn]',
  host: {
    class: 'k-btn',
    '[class.k-btn--ghost]': 'variant() === "ghost"',
    '[class.k-btn--danger]': 'variant() === "danger"',
    '[class.k-btn--secondary]': 'variant() === "secondary"',
    '[class.k-btn--sm]': 'size() === "sm"',
  },
})
export class ButtonDirective {
  readonly variant = input<'primary' | 'secondary' | 'ghost' | 'danger'>(
    'primary',
  );
  readonly size = input<'md' | 'sm'>('md');
}

/** Block container: heading, optional "see all" link and the dummy ribbon. */
@Component({
  selector: 'sfl-card',
  imports: [PageDirective, PeopleTextComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // `title` is an input: without this the host keeps it as a native tooltip over the whole card
  host: { '[attr.title]': 'null' },
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .card {
      height: 100%;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      padding: var(--sfl-pad-card);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    /* Done: the accent marks it, nothing moves */
    .card.done {
      border-color: var(--sfl-accent);
      background: color-mix(in srgb, var(--sfl-accent) 6%, var(--sfl-surface));
    }
    /* Waits for the reader: a bright piece of the border runs around the card */
    .card.attention {
      border: 2px solid transparent;
      background:
        linear-gradient(var(--sfl-surface), var(--sfl-surface)) padding-box,
        conic-gradient(
            from var(--sfl-run-angle),
            var(--sfl-accent),
            transparent 25%,
            transparent 75%,
            var(--sfl-accent)
          )
          border-box,
        linear-gradient(var(--sfl-border), var(--sfl-border)) border-box;
      animation: sfl-run 3s linear infinite;
    }
    @property --sfl-run-angle {
      syntax: '<angle>';
      inherits: false;
      initial-value: 0deg;
    }
    @keyframes sfl-run {
      to {
        --sfl-run-angle: 360deg;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .card.attention {
        animation: none;
        background: var(--sfl-surface);
        border: 2px dashed var(--sfl-accent);
      }
    }
    .card h2 {
      font-size: var(--sfl-fs-h2-compact);
    }
    .card.score {
      padding: 20px;
      gap: 14px;
      background: var(--sfl-score-bg);
      color: var(--sfl-text);
      border-color: transparent;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
    }
    .dummy {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border: 1px dashed var(--sfl-muted);
      color: var(--sfl-muted);
      border-radius: var(--sfl-radius-pill);
      padding: 0 8px;
    }
  `,
  template: `
    <section
      class="card"
      [class.score]="tone() === 'score'"
      [attr.data-theme]="tone() === 'score' ? 'dark' : null"
      [class.done]="state() === 'done'"
      [class.attention]="state() === 'attention'"
      [attr.aria-label]="title()"
      [attr.data-dummy]="dummy() ? flag() : null"
    >
      @if (title()) {
        <header>
          @if (sub()) {
            <h3>
              <sfl-people-text
                [text]="title()"
                [people]="people()"
              />
            </h3>
          } @else {
            <h2>
              <sfl-people-text
                [text]="title()"
                [people]="people()"
              />
            </h2>
          }
          <span class="k-row">
            @if (dummy() && showMarker()) {
              <span
                class="dummy"
                [title]="needs()"
              >
                dummy
              </span>
            }
            @if (link() && linkLabel()) {
              <a
                class="k-link"
                *sflPage="link()!"
                [routerLink]="link()"
              >
                {{ linkLabel() }}
              </a>
            }
          </span>
        </header>
      }
      <ng-content />
    </section>
  `,
})
export class CardComponent {
  private readonly features = inject(FeatureService);
  readonly title = input('');
  /** Who the title names: their names get the hint (S10.95). */
  readonly people = input<readonly NamedPerson[]>([]);
  readonly link = input<string | null>(null);
  readonly linkLabel = input('');
  readonly tone = input<'default' | 'score'>('default');
  /** `done`: finished, marked by the accent; `attention`: waits for the reader, its border runs. */
  readonly state = input<'default' | 'done' | 'attention'>('default');
  /** A card inside a section: the title is an h3 of the boards. */
  readonly sub = input(false);
  readonly flag = input<FeatureKey | null>(null);
  readonly dummy = computed(() => {
    const f = this.flag();
    return f ? this.features.isDummy(f) : false;
  });
  readonly needs = computed(() => {
    const f = this.flag();
    return f ? this.features.info(f).needs : '';
  });
  readonly showMarker = computed(() => this.features.showMarkers);
}

/** Page section of the boards: an h2 with an optional link, no frame. */
@Component({
  selector: 'sfl-section',
  imports: [PageDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    section {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
    }
    .dummy {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border: 1px dashed var(--sfl-muted);
      color: var(--sfl-muted);
      border-radius: var(--sfl-radius-pill);
      padding: 0 8px;
    }
  `,
  template: `
    <section
      [attr.aria-label]="title()"
      [attr.data-dummy]="dummy() ? flag() : null"
    >
      <header>
        <h2>{{ title() }}</h2>
        <span class="k-row">
          @if (dummy() && showMarker()) {
            <span
              class="dummy"
              [title]="needs()"
            >
              dummy
            </span>
          }
          @if (link() && linkLabel()) {
            <a
              class="k-link"
              *sflPage="link()!"
              [routerLink]="link()"
            >
              {{ linkLabel() }}
            </a>
          }
        </span>
      </header>
      <ng-content />
    </section>
  `,
})
export class SectionComponent {
  private readonly features = inject(FeatureService);
  readonly title = input.required<string>();
  readonly link = input<string | null>(null);
  readonly linkLabel = input('');
  readonly flag = input<FeatureKey | null>(null);
  readonly dummy = computed(() => {
    const f = this.flag();
    return f ? this.features.isDummy(f) : false;
  });
  readonly needs = computed(() => {
    const f = this.flag();
    return f ? this.features.info(f).needs : '';
  });
  readonly showMarker = computed(() => this.features.showMarkers);
}

@Component({
  selector: 'sfl-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 700;
      padding: 2px 10px;
      border-radius: var(--sfl-radius-pill);
      border: 1px solid var(--sfl-border);
      white-space: nowrap;
    }
    :host(.accent) {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      border-color: var(--sfl-accent);
    }
    :host(.outline) {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
    }
    :host(.muted) {
      background: var(--sfl-chip);
    }
    :host(.neg) {
      border-color: var(--sfl-neg);
      color: var(--sfl-neg);
    }
  `,
  host: { '[class]': 'tone()' },
  template: `
    <ng-content />
  `,
})
export class BadgeComponent {
  readonly tone = input<'default' | 'accent' | 'outline' | 'muted' | 'neg'>(
    'default',
  );
}

/**
 * A photo in a square, or the initials when there is none or it does not load. A person who died
 * has the black ribbon at its corner (S8.32); `--sfl-avatar-mark` moves it inside a picture whose
 * edges are cut.
 */
@Component({
  selector: 'sfl-avatar',
  imports: [MemorialRibbonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      overflow: hidden;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-muted);
      font-family: var(--sfl-font-head);
      font-weight: 600;
      letter-spacing: 0.04em;
    }
    :host(.accent) {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    :host(.marked) {
      position: relative;
      overflow: visible;
    }
    :host(.marked) img {
      border-radius: inherit;
    }
    sfl-memorial-ribbon {
      position: absolute;
      right: var(--sfl-avatar-mark, -7px);
      bottom: var(--sfl-avatar-mark, -7px);
      margin: 0;
      padding: 1px;
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
    }
  `,
  host: {
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.38',
    '[class.accent]': 'accent()',
    '[class.marked]': 'marked()',
    '[attr.aria-hidden]': 'marked() ? null : "true"',
  },
  template: `
    @if (picture(); as p) {
      @if (failed() !== p.src) {
        <!-- No referrer: Google does not learn which page shows the photo -->
        <img
          loading="lazy"
          [src]="p.src"
          [srcset]="p.srcset ?? ''"
          [sizes]="size() + 'px'"
          alt=""
          referrerpolicy="no-referrer"
          (error)="failed.set(p.src)"
        />
      } @else {
        <span aria-hidden="true">{{ text() }}</span>
      }
    } @else {
      <span aria-hidden="true">{{ text() }}</span>
    }
    @if (marked()) {
      <sfl-memorial-ribbon [size]="markSize()" />
    }
  `,
})
export class AvatarComponent {
  readonly text = input.required<string>();
  readonly size = input(40);
  readonly accent = input(false);
  /** A photo: the own one or what Google said; the initials stay as a fallback. */
  readonly src = input<string | null>(null);
  /** The person has died: the ribbon at the corner, with `FF_PUBLIC_MEMORIAL_RIBBON`. */
  readonly deceased = input(false);
  private readonly features = inject(FeatureService);
  protected readonly marked = computed(
    () => this.deceased() && this.features.isOn('FF_PUBLIC_MEMORIAL_RIBBON'),
  );
  protected readonly markSize = computed(() =>
    Math.round(Math.min(32, Math.max(18, this.size() * 0.3))),
  );
  protected readonly picture = computed(() =>
    pictureSource(this.src(), this.size()),
  );
  /** The address that did not load: another photo gets its own try. */
  protected readonly failed = signal('');
}

/** W/D/L form: letters, never colour alone. */
@Component({
  selector: 'sfl-form-dots',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      gap: 3px;
    }
    span {
      width: 20px;
      height: 20px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      border-radius: 2px;
      background: var(--sfl-chip);
    }
    .W {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .L {
      background: transparent;
      border: 1px solid var(--sfl-neg);
      color: var(--sfl-neg);
    }
    /* A game of an injury, whatever its outcome: a small cross in the corner */
    .hurt {
      position: relative;
    }
    .hurt::after {
      content: '✚';
      position: absolute;
      top: -5px;
      right: -5px;
      width: 11px;
      height: 11px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      font-size: 7px;
      line-height: 1;
      background: var(--sfl-surface);
      color: var(--sfl-neg);
      box-shadow: 0 0 0 1px var(--sfl-neg);
    }
    /* Injured (GLOSSARY «Исход»): he was there, nobody can say whether he won */
    .I {
      background: transparent;
      border: 1px dashed var(--sfl-muted);
      color: var(--sfl-muted);
    }
  `,
  template: `
    @for (c of letters(); track $index) {
      <span
        [class]="(c === '?' ? 'U' : c) + (hurt($index, c) ? ' hurt' : '')"
        [attr.title]="
          hurt($index, c)
            ? title(c) + ' · ' + t().form.hurt
            : (title(c) ?? null)
        "
      >
        {{ c === 'I' ? '✚' : (outcome(c)?.letter ?? c) }}
      </span>
    }
  `,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
})
export class FormDotsComponent {
  readonly form = input.required<string>();
  /** The places in the form of the games of an injury; an `I` has its own sign already. */
  readonly injured = input<readonly number[]>([]);
  readonly letters = computed(() => this.form().split(''));
  protected hurt(index: number, letter: string): boolean {
    return letter !== 'I' && this.injured().includes(index);
  }
  protected readonly t = KIT_TEXTS;
  protected outcome(letter: string) {
    const { outcomes } = LEAGUE_TEXTS();
    return letter in outcomes
      ? outcomes[letter as keyof typeof outcomes]
      : undefined;
  }
  protected title(letter: string): string | undefined {
    const { form } = this.t();
    if (letter === 'I') return `${form.injured}: ${form.noHalf}`;
    if (letter === '?') return `${form.unknown}: ${form.noHalves}`;
    return this.outcome(letter)?.name;
  }
  protected readonly label = computed(() => {
    const { form } = this.t();
    const said = this.letters().map(
      (c, i) =>
        (this.title(c)?.split(':')[0] ?? c) +
        (this.hurt(i, c) ? ` (${form.injured.toLowerCase()})` : ''),
    );
    return `${form.label} ${said.join(', ')}`;
  });
}

/** Number card with an "i" tooltip (title attribute: keyboard and touch friendly via details). */
@Component({
  selector: 'sfl-stat',
  imports: [MetricHintComponent, PeopleTextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .stat {
      background: var(--sfl-surface-2);
      border-radius: var(--sfl-radius);
      padding: 12px 14px;
      height: 100%;
    }
    .label {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .value {
      font-family: var(--sfl-font-head);
      font-weight: 700;
      font-size: 30px;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .value.accent {
      color: var(--sfl-accent);
    }
    .sub {
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .i {
      cursor: help;
      border: 1px solid var(--sfl-muted);
      border-radius: 50%;
      width: 16px;
      height: 16px;
      font-size: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-transform: none;
    }
  `,
  template: `
    <div class="stat">
      <div class="label">
        <sfl-people-text
          [text]="label()"
          [people]="people()"
        />
        @if (metric(); as m) {
          <sfl-metric-hint [metric]="m" />
        } @else if (tip()) {
          <span
            class="i"
            tabindex="0"
            role="img"
            [title]="tip()"
            [attr.aria-label]="tip()"
          >
            i
          </span>
        }
      </div>
      <div
        class="value"
        [class.accent]="accent()"
      >
        {{ value() }}
      </div>
      @if (sub()) {
        <div class="sub">{{ sub() }}</div>
      }
    </div>
  `,
})
export class StatComponent {
  readonly label = input.required<string>();
  /** Who the label names: their names get the hint (S10.95). */
  readonly people = input<readonly NamedPerson[]>([]);
  readonly value = input.required<string | number>();
  readonly sub = input('');
  readonly tip = input('');
  /** A metric of the catalog: its hint replaces the plain tip (S10.109). */
  readonly metric = input<MetricKey | null>(null);
  readonly accent = input(false);
}

const ARROWS: Readonly<Record<string, 1 | -1>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** Segmented control (season, system, view); an option may have an icon before its words. */
@Component({
  selector: 'sfl-segmented',
  imports: [IconComponent, PersonNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* One frame around all, the chosen part is white: one of several (S10.181, S10.189) */
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      /* As wide as its words, also in a column that stretches its blocks */
      width: fit-content;
      max-width: 100%;
      border: 1px solid var(--sfl-muted);
      border-radius: var(--sfl-radius);
      overflow: hidden;
    }
    button {
      display: inline-flex;
      flex: 1 0 auto;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 36px;
      padding: 0 12px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
      cursor: pointer;
    }
    button[aria-checked='true'] {
      background: var(--sfl-text);
      color: var(--sfl-bg);
    }
    button:focus-visible {
      outline-offset: -4px;
    }
    /* The accent is lost on the light part, and the focus is nearly always there (S11.11) */
    button[aria-checked='true']:focus-visible {
      outline-color: var(--sfl-bg);
    }
    @media (pointer: coarse) {
      button {
        min-height: 42px;
      }
    }
  `,
  host: {
    role: 'radiogroup',
    '[attr.aria-label]': 'label() || t().options',
  },
  template: `
    @for (o of options(); track o; let i = $index) {
      <button
        #radio
        type="button"
        role="radio"
        [attr.lang]="langs()[o] ?? null"
        [attr.aria-checked]="o === value()"
        [attr.tabindex]="i === stop() ? 0 : -1"
        (click)="changed.emit(o)"
        (keydown)="onKey($event, i)"
      >
        @if (icons()[o]; as icon) {
          <sfl-icon
            [name]="icon"
            [size]="16"
          />
        }
        <sfl-person-name
          [of]="people()[o]"
          [text]="labels()[o] ?? o"
        />
      </button>
    }
  `,
})
export class SegmentedComponent {
  readonly options = input.required<readonly string[]>();
  readonly value = input.required<string>();
  /** Empty: "Options" in the language of the page. */
  readonly label = input('');
  /** What an option says when its value stays the same in every language. */
  readonly labels = input<Readonly<Record<string, string>>>({});
  protected readonly t = KIT_TEXTS;
  /** The icon of an option, by its words: `{ Table: 'view-table' }`. */
  readonly icons = input<Readonly<Record<string, string>>>({});
  /** The language of an option that is not the one of the page: `{ Latviešu: 'lv' }`. */
  readonly langs = input<Readonly<Record<string, string>>>({});
  /** The player id of an option that is a person, for the hint at the name. */
  readonly people = input<Readonly<Record<string, string>>>({});
  readonly changed = output<string>();

  private readonly radios =
    viewChildren<ElementRef<HTMLButtonElement>>('radio');
  /** Tab stops once in the group: on the chosen option, on the first if none is chosen. */
  protected readonly stop = computed(() =>
    Math.max(0, this.options().indexOf(this.value())),
  );

  /** A radio group (WAI-ARIA APG): the arrows move the focus and the choice, round the ends. */
  protected onKey(event: KeyboardEvent, i: number) {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const options = this.options();
    const next = (i + step + options.length) % options.length;
    this.radios()[next].nativeElement.focus();
    this.changed.emit(options[next]);
  }
}

@Component({
  selector: 'sfl-page-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 12px 24px;
    }
    .lead {
      color: var(--sfl-muted);
      max-width: 35em;
      margin-top: 4px;
    }
    /* The marks under Ņ, Ķ and Ļ of a Latvian title reach the line below */
    h1:lang(lv) + .lead {
      margin-top: 12px;
    }
  `,
  template: `
    <div>
      <h1>{{ title() }}</h1>
      @if (lead()) {
        <p class="lead">{{ lead() }}</p>
      }
    </div>
    <div class="k-row"><ng-content /></div>
  `,
})
export class PageHeadComponent {
  readonly title = input.required<string>();
  readonly lead = input('');
}

/**
 * Loading, empty and error states of a block (board "States"). Loading draws skeleton rows
 * of the size of the list it stands for, so the page does not jump when the data comes;
 * empty and error are a card with an icon, a title, a line of text and actions.
 */
@Component({
  selector: 'sfl-state',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-kind]': 'kind()' },
  styles: `
    :host {
      display: block;
    }
    .box {
      display: grid;
      justify-items: center;
      gap: 6px;
      padding: var(--sfl-gap-xl) var(--sfl-gap-lg);
      text-align: center;
      border: 1px dashed var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: radial-gradient(
        ellipse at top,
        color-mix(in srgb, var(--tone) 8%, transparent),
        transparent 70%
      );
      --tone: var(--sfl-accent);
    }
    :host([data-kind='error']) .box {
      --tone: var(--sfl-neg);
      border-style: solid;
      border-color: color-mix(in srgb, var(--sfl-neg) 40%, var(--sfl-border));
    }
    .disc {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      margin-bottom: 6px;
      border-radius: var(--sfl-radius-pill);
      color: var(--tone);
      background: color-mix(in srgb, var(--tone) 14%, transparent);
      box-shadow: 0 0 0 6px color-mix(in srgb, var(--tone) 6%, transparent);
    }
    .title {
      margin: 0;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h3);
      font-weight: 700;
      line-height: 1.3;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    p {
      margin: 0;
      max-width: 22em;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--sfl-gap);
      margin-top: var(--sfl-gap);
    }
    .actions:empty {
      display: none;
    }
    .sk-row {
      display: grid;
      grid-template-columns: 28px 1fr auto;
      align-items: center;
      gap: var(--sfl-gap);
      padding: 10px 4px;
      border-bottom: 1px solid var(--sfl-border);
    }
    .sk-row:last-child {
      border-bottom: 0;
    }
    .sk {
      height: 12px;
      border-radius: 2px;
      background: linear-gradient(
        90deg,
        var(--sfl-surface-2) 0%,
        color-mix(in srgb, var(--sfl-surface-2) 60%, var(--sfl-text) 8%) 50%,
        var(--sfl-surface-2) 100%
      );
      background-size: 200% 100%;
      animation: sk-shine 1.4s ease-in-out infinite;
    }
    .sk-dot {
      width: 28px;
      height: 28px;
      border-radius: var(--sfl-radius-pill);
    }
    .sk-lines {
      display: grid;
      gap: 6px;
    }
    .sk-end {
      width: 48px;
    }
    /* The cell of a player: chip and name on one line, the nickname under it */
    .sk-who {
      display: grid;
      gap: 4px;
    }
    .sk-line {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sk-sub {
      height: 10px;
    }
    .sk-chip {
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: var(--sfl-radius);
    }
    .sk-num {
      display: inline-block;
      width: 24px;
    }
    /* Cards: boxes of the size of a card; grid: months of four Saturdays (S10.120) */
    .sk-cards,
    .sk-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: var(--sfl-gap);
    }
    .sk-card {
      display: grid;
      gap: 10px;
      padding: var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .sk-big {
      width: 72px;
      height: 24px;
    }
    .sk-btn {
      width: 120px;
      height: 32px;
      border-radius: var(--sfl-radius);
    }
    .sk-month {
      display: grid;
      gap: 8px;
    }
    .sk-cells {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .sk-cell {
      height: 68px;
      border-radius: var(--sfl-radius);
    }
    @keyframes sk-shine {
      from {
        background-position: 100% 0;
      }
      to {
        background-position: -100% 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sk {
        animation: none;
      }
    }
  `,
  template: `
    @if (kind() === 'loading' && cols().length) {
      <div
        class="k-scroll"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <table
          class="k-table sk-table"
          aria-hidden="true"
        >
          <thead>
            <tr>
              @for (c of cols(); track $index) {
                <th [class.r]="c.kind === 'num'">{{ c.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of skeleton(); track $index) {
              <tr>
                @for (c of cols(); track $index) {
                  <td [class.r]="c.kind === 'num'">
                    @switch (c.kind) {
                      @case ('person') {
                        <div class="sk-who">
                          <div class="sk-line">
                            <div class="sk sk-chip"></div>
                            <div
                              class="sk"
                              [style.width.px]="row.mainPx"
                            ></div>
                          </div>
                          <div
                            class="sk sk-sub"
                            [style.width.px]="row.subPx"
                          ></div>
                        </div>
                      }
                      @case ('num') {
                        <div class="sk sk-num"></div>
                      }
                      @case ('short') {
                        <div class="sk sk-num"></div>
                      }
                      @default {
                        <div
                          class="sk"
                          [style.width.px]="row.textPx"
                        ></div>
                      }
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
        <span class="k-visually-hidden">{{ title() || t().loading }}</span>
      </div>
    } @else if (kind() === 'loading' && layout() !== 'list') {
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div
          [class]="layout() === 'cards' ? 'sk-cards' : 'sk-grid'"
          aria-hidden="true"
        >
          @for (row of skeleton(); track $index) {
            @if (layout() === 'cards') {
              <div class="sk-card">
                <div
                  class="sk"
                  [style.width.%]="row.main"
                ></div>
                <div class="sk sk-big"></div>
                <div
                  class="sk"
                  [style.width.%]="row.sub"
                ></div>
                <div class="sk sk-btn"></div>
              </div>
            } @else {
              <div class="sk-month">
                <div
                  class="sk"
                  [style.width.px]="row.textPx"
                ></div>
                <div class="sk-cells">
                  @for (c of [1, 2, 3, 4]; track c) {
                    <div class="sk sk-cell"></div>
                  }
                </div>
              </div>
            }
          }
        </div>
        <span class="k-visually-hidden">{{ title() || t().loading }}</span>
      </div>
    } @else if (kind() === 'loading') {
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        @for (row of skeleton(); track $index) {
          <div
            class="sk-row"
            aria-hidden="true"
          >
            <div class="sk sk-dot"></div>
            <div class="sk-lines">
              <div
                class="sk"
                [style.width.%]="row.main"
              ></div>
              <div
                class="sk"
                [style.width.%]="row.sub"
              ></div>
            </div>
            <div class="sk sk-end"></div>
          </div>
        }
        <span class="k-visually-hidden">{{ title() || t().loading }}</span>
      </div>
    } @else {
      <div
        class="box"
        [attr.role]="kind() === 'error' ? 'alert' : null"
      >
        <span
          class="disc"
          aria-hidden="true"
        >
          <sfl-icon
            [name]="icon() || (kind() === 'error' ? 'warn' : 'info')"
            [size]="26"
          />
        </span>
        @if (inBlock) {
          <h3 class="title">{{ title() }}</h3>
        } @else {
          <h2 class="title">{{ title() }}</h2>
        }
        @if (text()) {
          <p>{{ text() }}</p>
        }
        <div class="actions"><ng-content /></div>
      </div>
    }
  `,
})
export class StateComponent {
  protected readonly t = KIT_TEXTS;
  /** Under the title of a card or a section it is one level lower: no level is skipped (S11.15). */
  protected readonly inBlock = !!(
    inject(CardComponent, { optional: true }) ??
    inject(SectionComponent, { optional: true })
  );
  readonly kind = input<'loading' | 'empty' | 'error'>('empty');
  readonly title = input('');
  readonly text = input('');
  /** The icon of an empty or failed block; by default `info` and `warn`. */
  readonly icon = input('');
  /** How many skeleton rows stand for the list while it loads. */
  readonly rows = input(3);
  /**
   * The columns of the table it stands for, so the skeleton has the same head and widths:
   * `'Player:person'` (chip and two lines), `'Goals:num'` (a short bar on the right),
   * `'#:short'` (a short bar on the left), `'Date'` (a line of text). Empty: rows of a list.
   */
  readonly columns = input<readonly string[]>([]);
  /** Without columns: rows of a list, boxes of cards, or months of a calendar grid. */
  readonly layout = input<'list' | 'cards' | 'grid'>('list');
  protected readonly cols = computed(() =>
    this.columns().map(c => {
      const [label, kind = 'text'] = c.split(':');
      return { label, kind };
    }),
  );
  /** Rows of different width: a skeleton of equal bars reads as a stripe, not as a list. */
  protected readonly skeleton = computed(() =>
    Array.from({ length: Math.max(1, this.rows()) }, (_, i) => ({
      main: [62, 48, 70, 55][i % 4],
      sub: [34, 26, 40, 30][i % 4],
      mainPx: [72, 60, 84, 66][i % 4],
      subPx: [128, 104, 140, 116][i % 4],
      textPx: [64, 80, 56, 72][i % 4],
    })),
  );
}

/** The yellow team against the red one: a split bar. */
@Component({
  selector: 'sfl-split-bar',
  imports: [TeamNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .bar {
      display: flex;
      height: 14px;
      border-radius: 2px;
      overflow: hidden;
      gap: 2px;
      /* A bar is not a text: the yellow team is yellow on beige too (S10.50) */
      --sfl-team-yellow: var(--sfl-fill);
    }
    .a {
      background: var(--sfl-team-yellow);
    }
    .b {
      background: var(--sfl-team-red);
    }
    .labels {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 14px;
      gap: 12px;
      margin-bottom: 4px;
    }
    .labels > :last-child {
      text-align: right;
    }
  `,
  template: `
    <div class="labels">
      <span>
        <sfl-team-name
          [name]="aLabel()"
          [person]="aPerson()"
        />
        &ngsp; {{ a() }}{{ unit() }}
      </span>
      <span>
        {{ b() }}{{ unit() }} &ngsp;
        <sfl-team-name
          [name]="bLabel()"
          [person]="bPerson()"
        />
      </span>
    </div>
    <div
      class="bar"
      role="img"
      [attr.aria-label]="
        aLabel() + ' ' + a() + unit() + ', ' + bLabel() + ' ' + b() + unit()
      "
    >
      <div
        class="a"
        [style.background]="aColor()"
        [style.flex]="a()"
      ></div>
      <div
        class="b"
        [style.background]="bColor()"
        [style.flex]="b()"
      ></div>
    </div>
  `,
})
export class SplitBarComponent {
  /** The captains, for the hints at their names. */
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly a = input.required<number>();
  readonly b = input.required<number>();
  readonly aLabel = input.required<string>();
  readonly bLabel = input.required<string>();
  readonly unit = input('');
  /** The colours of the teams, when the first one is not the yellow. */
  readonly aColor = input<string | null>(null);
  readonly bColor = input<string | null>(null);
}
