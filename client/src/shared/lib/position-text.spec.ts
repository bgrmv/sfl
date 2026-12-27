import { POSITION_DETAILS, POSITION_ROLES, positionName } from '@sfl/schemas';
import { describe, expect, it } from 'vitest';
import { LEAGUE_TEXTS } from '../i18n/league';
import { positionText } from './position-text';

describe('positionText (S10.210)', () => {
  it('has a name for every position of the catalogue, in English the same one', () => {
    for (const { code } of POSITION_ROLES)
      expect(positionText(code)).toBe(positionName(code));
    for (const { role, code } of POSITION_DETAILS)
      expect(positionText(role, code)).toBe(positionName(role, code));
    expect(Object.keys(LEAGUE_TEXTS().positions)).toHaveLength(
      POSITION_ROLES.length + POSITION_DETAILS.length + 1,
    );
  });

  it('no role is "No position", an unknown one is shown as it is', () => {
    expect(positionText(null)).toBe('No position');
    expect(positionText('XX')).toBe('XX');
    expect(positionText('GK', 'SEA')).toBe('Goalkeeper');
  });
});
