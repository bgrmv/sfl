import type { CaptainsNextTexts } from './en';

export const RU: CaptainsNextTexts = {
  label: 'Предлагаемые капитаны ближайшей субботы',
  draft1: '1-й драфт',
  draft2: '2-й драфт',
  asCaptain: 'капитаном',
  firstGame: 'Первый матч капитаном',
  thisSeason: 'в этом сезоне',
  spare: 'Если кто-то из них не придёт:',
  rounds: {
    Quarterfinals: 'Четвертьфиналы',
    Semifinals: 'Полуфиналы',
    Final: 'Финал',
  },
  same: 'Тот же капитан',
  notMet: (a, b) => `${a} и ${b} ещё не встречались`,
  against: (a, b, won, draws, lost) =>
    `${a} — ${b}: победы ${won}, ничьи ${draws}, поражения ${lost}`,
};
