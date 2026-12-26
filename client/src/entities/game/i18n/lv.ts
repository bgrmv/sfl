import type { GameTexts } from './en';

export const LV: GameTexts = {
  scorers: { own: 'autogols', head: 'ar\u00A0galvu', penalty: 'pend.' },
  comeback: score => `Uzvara, atspēlējoties no ${score}`,
  draw: 'Neizšķirts',
  cleanSheet: 'Bez ielaistiem vārtiem',
  noMvp: 'Bez MVP',
};
