import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words around the comments of a game (S10.210). */
export const COMMENT_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
