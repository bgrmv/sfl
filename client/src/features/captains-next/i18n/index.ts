import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The two captains of the next Saturday (S10.204). */
export const CAPTAINS_NEXT_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
