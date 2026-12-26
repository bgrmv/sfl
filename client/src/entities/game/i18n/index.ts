import { defineTexts } from '@shared/i18n';
import { EN } from './en';

/** What a game is remembered by and how its goals were scored (S10.204). */
export const GAME_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
