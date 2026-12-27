import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The words of Statistics and Players (S10.211). */
export const STATS_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
