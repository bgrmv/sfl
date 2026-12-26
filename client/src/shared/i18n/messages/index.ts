import { defineTexts } from '../texts';
import { EN } from './en';

export type { MessageTexts } from './en';

/** Errors, confirmations and network messages of every page (S10.206). */
export const MESSAGE_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
