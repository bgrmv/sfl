import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** Why two captains are suggested (S10.204). */
export const PLAYER_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
