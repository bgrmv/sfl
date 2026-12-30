/**
 * The games of the league (GLOSSARY: Дружеская игра, S10.227): every read that counts, ranks or
 * lists the weeks of a season has it in the filter. A game saved before the kinds has none.
 */
export const LEAGUE_GAMES = { kind: { $ne: 'friendly' as const } };
