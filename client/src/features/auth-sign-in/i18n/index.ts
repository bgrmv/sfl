import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of the sign-in (S10.205). */
export const SIGN_IN_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
