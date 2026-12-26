import { defineTexts } from '../texts';
import { EN } from './en';

/** The words of the league that many pages say: teams, outcomes, counts (S10.204). */
export const LEAGUE_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
