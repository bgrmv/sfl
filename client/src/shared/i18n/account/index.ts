import { defineTexts } from '../texts';
import { EN } from './en';

/** What the forms about a person say alike: sign-in, registration, profile (S10.205). */
export const ACCOUNT_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
