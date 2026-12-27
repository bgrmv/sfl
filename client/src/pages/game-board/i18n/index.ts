import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of the page of a game (S10.210). */
export const GAME_PAGE_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
