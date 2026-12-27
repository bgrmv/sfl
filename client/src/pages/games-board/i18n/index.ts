import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of the list of games (S10.210). */
export const GAMES_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
