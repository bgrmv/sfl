import { defineTexts } from '../texts';
import { EN } from './en';

/** The words the kit says itself, whatever the page (S10.204). */
export const KIT_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
