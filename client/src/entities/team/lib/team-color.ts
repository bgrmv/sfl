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
  if (color === EnumTeamColor.Red) return 'var(--sfl-honda)';
  if (color === EnumTeamColor.Yellow || color === EnumTeamColor.White)
    return 'var(--sfl-bmw)';
  return place === 0 ? 'var(--sfl-bmw)' : 'var(--sfl-honda)';
}
