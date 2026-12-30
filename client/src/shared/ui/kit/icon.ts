import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

const STROKE = { bold: 2.4, regular: 1.8, light: 1.3 } as const;

/** Lines at 45° between the number and the outline of a medal; the number stays on a plain field. */
const MEDAL_HATCH =
  'M4.8 14L11.5 7.3M5 16.4L7 14.4M11.9 9.5L13.9 7.5M5.8 18.2L7.4 16.5M14 9.9L15.7 8.3M6.9 19.6L8.5 18M15.5 11L17.1 9.4M8.3 20.7L10 19.1M16.6 12.5L18.2 10.8M10.1 21.5L12.1 19.5M17 14.6L19 12.6M12.5 21.7L19.2 15';

/** A medal: the ribbon, the disc, the outline, the hatching and the place written on it. */
function medal(place: number): string {
  const on = 'var(--icon-on, var(--sfl-on-medal, #0D0C0A))';
  return (
    '<path d="M7 1.5l3 5.5M17 1.5l-3 5.5" stroke-width="2.4"/>' +
    '<circle cx="12" cy="14.5" r="8.5" fill="currentColor" stroke="none"/>' +
    `<path data-hatch d="${MEDAL_HATCH}" stroke="${on}" stroke-width=".7" stroke-opacity=".6"/>` +
    `<circle data-outline cx="12" cy="14.5" r="7.2" stroke="${on}" stroke-width=".9"/>` +
    `<text x="12" y="18.3" text-anchor="middle" font-size="10.5" font-weight="800" font-family="sans-serif" fill="${on}" stroke="none">${place}</text>`
  );
}

/**
 * A draw (S10.233), of the family of the medals: a square plate of its own metal, the outline, the
 * hatching in the corners and two hands that meet.
 */
function draw(): string {
  const on = 'var(--icon-on, var(--sfl-on-medal, #0D0C0A))';
  return (
    '<rect data-icon-draw x="0" y="0" width="24" height="24" rx="1.5" fill="currentColor" stroke="none"/>' +
    `<path data-hatch d="M2 6.5L6.5 2M2 9L9 2M2 4L4 2M17.5 22L22 17.5M15 22L22 15M20 22L22 20" stroke="${on}" stroke-width=".7" stroke-opacity=".6"/>` +
    `<rect data-outline x="1.7" y="1.7" width="20.6" height="20.6" rx=".6" stroke="${on}" stroke-width=".9"/>` +
    `<path d="M3.2 7.6L6 6.7L8.3 14L5.5 14.9zM20.8 7.6L18 6.7L15.7 14L18.5 14.9z" fill="${on}" stroke="none"/>` +
    `<path d="M7.2 8.4L10.6 7.5L12.4 8.3L16.8 8.4M12.4 8.3L9.3 10.9A1.2 1.2 0 0 0 10.9 12.7L13.2 11.1L16.4 13.9M8 13.6L11.4 16.7A1.2 1.2 0 0 0 13 16.6L16.4 13.9M12.2 14.2L14 15.8" stroke="${on}" stroke-width="1.5"/>`
  );
}

const PATHS: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  theme:
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 2.6 4 5.6 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.6-4-9s1.2-6.4 4-9z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  // The crest of a team: a filled shield in the colour of the team
  crest:
    '<path d="M12 .75l9 3v7.5c0 6-3.75 9.75-9 12-5.25-2.25-9-6-9-12v-7.5z" fill="currentColor" stroke="none"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 5h-5L8 10z"/>',
  trophy:
    '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8"/>',
  // The places of a ranking (Statistics, S10.30): the steps 2, 1, 3; the star is MVP
  podium:
    '<path d="M1.5 21.5h21M2 21.5V14h6v7.5M8 21.5V9h8v12.5M16 21.5V16h6v5.5"/><text x="5" y="19.6" text-anchor="middle" font-size="6" font-weight="700" font-family="sans-serif" fill="currentColor" stroke="none">2</text><text x="12" y="15.6" text-anchor="middle" font-size="6" font-weight="700" font-family="sans-serif" fill="currentColor" stroke="none">1</text><text x="19" y="20.4" text-anchor="middle" font-size="6" font-weight="700" font-family="sans-serif" fill="currentColor" stroke="none">3</text>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  // The swaps of the match wizard (S10.123): who, which colour, which side
  'swap-captains':
    '<circle cx="6" cy="12" r="2.5"/><path d="M1.5 21c0-2.6 2-4.5 4.5-4.5s4.5 1.9 4.5 4.5"/><circle cx="18" cy="12" r="2.5"/><path d="M13.5 21c0-2.6 2-4.5 4.5-4.5s4.5 1.9 4.5 4.5"/><path d="M7 5h10M14.5 2.5 17 5l-2.5 2.5M9.5 2.5 7 5l2.5 2.5"/>',
  'swap-colours':
    '<path d="M2.5 10.5h8v4.5c0 3.2-1.8 5.3-4 6.5-2.2-1.2-4-3.3-4-6.5z" fill="currentColor"/><path d="M13.5 10.5h8v4.5c0 3.2-1.8 5.3-4 6.5-2.2-1.2-4-3.3-4-6.5z"/><path d="M7 5h10M14.5 2.5 17 5l-2.5 2.5M9.5 2.5 7 5l2.5 2.5"/>',
  // The old games that wait (S10.40)
  inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
  // The menus of the wizard toolbar (S10.124): a clipboard of checks, a page with a pencil
  checklist:
    '<rect x="4.5" y="4" width="15" height="17.5" rx="2"/><path d="M9 4V2.5h6V4M8 10l1.5 1.5L12 9M8 16l1.5 1.5L12 15M14.5 10.5H17M14.5 16.5H17"/>',
  notepad:
    '<path d="M13 3.5H6a1.5 1.5 0 0 0-1.5 1.5v14A1.5 1.5 0 0 0 6 20.5h11a1.5 1.5 0 0 0 1.5-1.5v-7"/><path d="M8 9.5h3.5M8 13.5h6M8 17h6"/><path d="M17.5 2.5l2.5 2.5-6.5 6.5H11V9z"/>',
  'swap-sides':
    '<rect x="2" y="4" width="20" height="16" rx="1.5"/><path d="M12 4v16M5 9.5h5M8 7.5l2 2-2 2M19 14.5h-5M16 12.5l-2 2 2 2"/>',
  // The grip of a line that is dragged (the goal order, S10.127)
  grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3.2"/>',
  // The metrics of the hints (S10.127): plus-minus and the scales of the balance
  'plus-minus': '<path d="M12 4v10M7 9h10M7 20h10"/>',
  balance:
    '<path d="M12 4v16M8 20h8M4 7h16M6 7l-3 6a3 2 0 006 0zM18 7l-3 6a3 2 0 006 0z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  // The stages of a game (S10.145), drawn as the cells of the ribbon of Saturdays draw them
  flag: '<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  hourglass: '<path d="M7 4h10M7 20h10M8 4v3l4 5-4 5v3M16 4v3l-4 5 4 5v3"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  skipped: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  // The states of the saving (S10.144): read only, on its way, to save, failed
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.6L20 16M20 20v-4h-4"/>',
  save: '<path d="M7 18.5H6a4 4 0 0 1-.6-7.95A6 6 0 0 1 17 8.5h.5a4.5 4.5 0 0 1 .5 9"/><path d="M12 20.5v-8M9 15.5l3-3 3 3"/>',
  'cloud-off':
    '<path d="M7 18.5H6a4 4 0 0 1-.6-7.95A6 6 0 0 1 17 8.5h.5a4.5 4.5 0 0 1 1.6 8.7M3 3l18 18"/>',
  move: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  // The notifications (S10.159)
  bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21.5h4M12 5V3"/>',
  // The admin menu: all games, the games that wait, access, comments
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  missing:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M10 14l4 4M14 14l-4 4"/>',
  // The views of a list (S10.120): a table of rows, a grid of cards; the calendar is `calendar`
  'view-table':
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14.5h18M9 9v11"/>',
  'view-cards':
    '<rect x="3" y="4" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="7" rx="1.5"/><rect x="3" y="13" width="7.5" height="7" rx="1.5"/><rect x="13.5" y="13" width="7.5" height="7" rx="1.5"/>',
  // The public main menu: home, two bars side by side, a page of rules
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h14V9.5M10 20v-5h4v5"/>',
  compare: '<path d="M4 20V10M10 20V4M14 20V8M20 20V13M2 20h20"/>',
  rules: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  // The groups of the admin menu: a pitch, two people, stacked sheets
  games:
    '<rect x="2.5" y="5" width="19" height="14" rx="1.5"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.8"/><path d="M2.5 9.5h2.5v5H2.5M21.5 9.5H19v5h2.5"/>',
  people:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.8c2 .7 3.4 2.4 4 5.2"/>',
  content:
    '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>',
  // The way into the admin from the public header: a shield with a check
  admin:
    '<path d="M12 3l8 3v6c0 4.6-3.2 7.7-8 9-4.8-1.3-8-4.4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"/>',
  comment:
    '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/>',
  // A label with its hole (S14.5)
  tag: '<path d="M3 4v7l10 10 8-8L11 3H4a1 1 0 0 0-1 1z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  video:
    '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/>',
  camera:
    '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 7l1.5-3h5L16 7"/>',
  vote: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9l2 2 4-4M8 16h8"/>',
  book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  // The tools of a list: a funnel, and the order by name (A over Z) or by points (bars from the longest)
  filter: '<path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/>',
  'sort-name':
    '<path d="M17 4v16M13.5 16.5 17 20l3.5-3.5"/><path d="M3 10.5 5.5 4 8 10.5M3.8 8.5h3.4M3 14h5l-5 6h5"/>',
  'sort-points':
    '<path d="M17 4v16M13.5 16.5 17 20l3.5-3.5"/><path d="M3 6h9M3 11h6.5M3 16h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  // Sprite of docs/design/icons.svg (S10.26): one meaning per icon, see reference-analysis.md.
  goal: '<circle cx="15" cy="12" r="6.5"/><path d="M15 8.8l2.8 2-1 3.3h-3.6l-1-3.3z"/><path d="M2 8.5h4M1 12h3.5M2 15.5h4"/>',
  'goal-head':
    '<circle cx="12" cy="5" r="3"/><circle cx="12" cy="15" r="3.8"/><path d="M5 22c0-2.8 3-4 7-4s7 1.2 7 4"/>',
  penalty:
    '<path d="M3 3.5h18V14H3z"/><circle cx="12" cy="19.5" r="2" fill="currentColor"/>',
  'own-goal':
    '<path d="M3 3.5h18V16H3z"/><circle cx="12" cy="10" r="2.8"/><path d="M12 19.5v2.5"/>',
  assist: '<path d="M4 12h13M12 6l6 6-6 6"/>',
  mvp: '<path fill="currentColor" stroke="none" d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  // The medals of MVP (S10.101, S10.178): `sfl-mvp-medal` gives them their colour
  'medal-1': medal(1),
  'medal-2': medal(2),
  'medal-3': medal(3),
  draw: draw(),
  injury:
    '<path d="M8.5 3h7M9.5 3L12 14M14.5 3L12 14M10.4 8.5h3.2M12 14v7M10.5 21h3"/>',
  captain:
    '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M14.8 9.2a3.8 3.8 0 1 0 0 5.6" stroke="var(--icon-on, var(--sfl-on-accent, #0D0C0A))"/>',
  // A fan (S10.141): the scarf, a mark of the person, never a role
  fan: '<path d="M3 6c5 2.5 13 2.5 18 0v4c-5 2.5-13 2.5-18 0zM14 12l1.5 8.5 3-.8-1.2-8.5"/><path d="M8 8.4v4M15 20.5l-.3 1.5M18.5 19.7l.4 1.5"/>',
  // The transfer at half-time (S10.127): two rounded arrows, one to each team
  dual: '<path d="M4 9.5h12M13 6l3.5 3.5L13 13M20 14.5H8M11 11l-3.5 3.5L11 18"/>',
  // A player taken out of a squad (S10.127)
  'remove-player':
    '<circle cx="9.5" cy="8" r="3.5"/><path d="M3 20.5c.6-3.7 3.2-5.8 6.5-5.8s5.9 2.1 6.5 5.8M16.5 11H22"/>',
  players:
    '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4.5 2 4.5 5"/>',
  chance: '<path d="M3 17l5-6 4 3 8-9"/><path d="M15 5h5v5"/>',
  // The strength of a player (S10.152): one season — a calendar with one marked week;
  // the career — the seasons stacked
  season:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><rect x="7" y="13" width="4" height="4" fill="currentColor" stroke="none"/>',
  career:
    '<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M7 11h14M11 5v4M17 5v4M4 17V6a2 2 0 0 1 2-2h9"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  server:
    '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  score:
    '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M12 6v12M7 12h.01M17 12h.01"/>',
  position:
    '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M12 5v14"/><circle cx="12" cy="12" r="2.5"/>',
  'pos-gk':
    '<path d="M8 11V6.5M11 11V4.5M14 11V5.5M17 11V8M6 11h11.5v5a5 5 0 0 1-5 5h-1.5a5 5 0 0 1-5-5zM6 13l-2.5-2.5"/>',
  'pos-def': '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
  'pos-mid': '<path d="M12 3v18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',
  'pos-fwd':
    '<path d="M6 17V9h4l1.5 3 5 1.5c1.7.5 2.5 1.5 2.5 3V17zM6 19.5h12M6 11.5L2.5 10M6 14L2 14.5"/>',
};

export const ICON_NAMES = Object.keys(PATHS);

@Component({
  selector: 'sfl-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* class="fill": the place of the icon gives the size */
    :host(.fill) {
      width: 100%;
    }
    :host(.fill) svg {
      width: 100%;
      height: auto;
    }
  `,
  template: `
    <!-- eslint-disable no-restricted-syntax -- drawings of this file, not data of people -->
    <svg
      aria-hidden="true"
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth()"
      stroke-linecap="round"
      stroke-linejoin="round"
      [innerHTML]="svg()"
    ></svg>
  `,
  host: { style: 'display:inline-flex' },
})
export class IconComponent {
  readonly name = input.required<keyof typeof PATHS | string>();
  readonly size = input(18);
  /** Bold for a main item of a menu, light for its sub items. */
  readonly weight = input<'bold' | 'regular' | 'light'>('regular');
  protected readonly strokeWidth = computed(() => STROKE[this.weight()]);
  // Static, trusted constants from this file only.
  private readonly sanitizer = inject(DomSanitizer);
  readonly svg = computed(() =>
    // eslint-disable-next-line no-restricted-syntax -- PATHS of this file, not data of people
    this.sanitizer.bypassSecurityTrustHtml(PATHS[this.name()] ?? ''),
  );
}
