import { defineTexts } from '../texts';
import { EN } from './en';

export type { MetricTexts } from './en';

/** The names of the metrics, what they mean and an example of each (S10.204). */
export const METRIC_TEXTS = defineTexts(EN, {
  lv: () => import('./lv').then(m => m.LV),
  ru: () => import('./ru').then(m => m.RU),
});
