import { type FeatureKey } from './feature-flags';

export interface RulesTab {
  label: string;
  href: string;
  flag: FeatureKey;
}

/**
 * The pages of the section «Rules»: one item in the main menu, a tab a page.
 * Here and not in the page slice: the header needs the list without loading the pages.
 */
export const RULES_TABS: readonly RulesTab[] = [
  { label: 'How points work', href: '/scoring', flag: 'FF_PAGE_SCORING' },
  { label: 'Codex', href: '/rules', flag: 'FF_PAGE_RULES' },
  { label: 'Symbols', href: '/rules/symbols', flag: 'FF_PAGE_SYMBOLS' },
];
