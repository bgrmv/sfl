import { EnumTeamColor } from '../model/team-color';

/**
 * The colour of a team on the screen comes from the team itself, not from its place:
 * the yellow team stays yellow and the red one red when the order of the teams changes
 * (owner 2026-12-19; GLOSSARY: Команда). The old WHITE of BMW is yellow too. A team without
 * a colour falls back to its place: the first yellow, the second red.
 */
export function teamColorVar(
  color: string | null | undefined,
  place = 0,
): string {
  if (color === EnumTeamColor.Red) return 'var(--sfl-team-red)';
  if (color === EnumTeamColor.Yellow || color === EnumTeamColor.White)
    return 'var(--sfl-team-yellow)';
  return place === 0 ? 'var(--sfl-team-yellow)' : 'var(--sfl-team-red)';
}

/**
 * The team on the screen is its colour: "Yellow", "Red" (owner 2026-12-19). More colours may
 * come and may mean something; the names BMW and HONDA stay only in the data.
 */
const COLOR_LABELS: Record<string, string> = {
  [EnumTeamColor.Yellow]: 'Yellow',
  [EnumTeamColor.White]: 'Yellow',
  [EnumTeamColor.Red]: 'Red',
};

/** "Yellow" or "Red" of a team; without a colour, by its place: the first yellow. */
export function teamColorLabel(
  color: string | null | undefined,
  place = 0,
): string {
  return (color && COLOR_LABELS[color]) ?? (place === 0 ? 'Yellow' : 'Red');
}
