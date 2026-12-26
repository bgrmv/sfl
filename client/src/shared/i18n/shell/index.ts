import { defineTexts } from '../texts';
import { EN } from './en';

export type { ShellTexts } from './en';

/** The texts around every page: the header, the menu, the footer (S10.202). */
export const SHELL_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
