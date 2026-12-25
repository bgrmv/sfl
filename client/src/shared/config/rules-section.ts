export interface RulesTab {
  label: string;
  href: string;
}

/**
 * The pages of the section «Rules»: one item in the main menu, a tab a page.
 * Here and not in the page slice: the header needs the list without loading the pages.
 */
export const RULES_TABS: readonly RulesTab[] = [
  { label: 'How points work', href: '/scoring' },
  { label: 'Codex', href: '/rules' },
  { label: 'Symbols', href: '/rules/symbols' },
];
