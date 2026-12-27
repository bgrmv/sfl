import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of the pages of comparison (S10.212). */
export const COMPARE_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
