import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The photos of the league and the large view of one (S10.204). */
export const MEDIA_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
