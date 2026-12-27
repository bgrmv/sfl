export const EN = {
  /** Beside the name of the author: "Kris (own goal)", "Kris ×3 (2 header, pen.)" */
  scorers: { own: 'own goal', head: 'header', penalty: 'pen.' },
  comeback: (score: string) => `Comeback from ${score}`,
  draw: 'Draw',
  cleanSheet: 'Clean sheet',
  noMvp: 'No MVP',
};

export type GameTexts = typeof EN;
