import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** The page of the notifications (S10.206). */
export const NOTIFICATION_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
