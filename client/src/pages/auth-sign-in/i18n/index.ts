import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of the request for access (S10.205). */
export const ACCESS_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
