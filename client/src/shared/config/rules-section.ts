/**
 * The pages of the section «Rules»: one item in the main menu, a tab a page.
 * Here and not in the page slice: the header needs the list without loading the pages.
 * Their names are in the texts of the menu (`@shared/i18n/shell`).
 */
export const RULES_TABS = ['/scoring', '/rules', '/rules/symbols'] as const;
