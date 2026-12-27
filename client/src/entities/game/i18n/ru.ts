import type { GameTexts } from './en';

export const RU: GameTexts = {
  scorers: { own: 'автогол', head: 'головой', penalty: 'пен.' },
  comeback: score => `Камбэк: победа после ${score}`,
  draw: 'Ничья',
  cleanSheet: 'Сухая победа',
  noMvp: 'Без MVP',
};
