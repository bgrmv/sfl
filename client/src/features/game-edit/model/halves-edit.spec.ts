import { EnumPlayerPosition, type RowHalves } from '@sfl/schemas';
import {
  INJURY_CHOICES,
  injuryOf,
  pickHalf,
  setInjury,
  switchedHalves,
} from './halves-edit';

const { Defender: DEF, Midfielder: MID, Forward: FWD } = EnumPlayerPosition;
const h = (position: EnumPlayerPosition | null) => ({
  position,
  positionDetail: null,
});

describe('Halves in the wizard: positions (S10.107)', () => {
  it('a pick in the 1st half sets the 2nd too', () => {
    expect(pickHalf([h(null), h(null)], 1, h(DEF))).toEqual([h(DEF), h(DEF)]);
    expect(pickHalf([h(DEF), h(DEF)], 1, h(MID))).toEqual([h(MID), h(MID)]);
  });

  it('the 2nd half changed by hand no longer follows the 1st', () => {
    const changed = pickHalf([h(DEF), h(DEF)], 2, h(FWD));
    expect(changed).toEqual([h(DEF), h(FWD)]);
    expect(pickHalf(changed, 1, h(MID))).toEqual([h(MID), h(FWD)]);
  });

  it('a 2nd half without a position takes the pick of the 1st', () => {
    expect(pickHalf([h(DEF), h(null)], 1, h(MID))).toEqual([h(MID), h(MID)]);
  });

  it('an empty 2nd half (not played) stays empty', () => {
    expect(pickHalf([h(DEF), null], 1, h(MID))).toEqual([h(MID), null]);
    expect(pickHalf([h(DEF), null], 2, h(MID))).toEqual([h(DEF), null]);
  });
});

describe('Halves in the wizard: the injury (S10.104)', () => {
  const both: RowHalves = [h(DEF), h(DEF)];

  it('writes the half of the injury and empties the 2nd half when it was not played', () => {
    expect(setInjury(both, '1st')).toEqual({
      halves: [h(DEF), null],
      injuredInHalf: 1,
    });
    expect(setInjury(both, '2nd')).toEqual({ halves: both, injuredInHalf: 2 });
  });

  it('no injury plays the 2nd half again, in the position of the 1st', () => {
    expect(setInjury([h(DEF), null], 'none')).toEqual({
      halves: both,
      injuredInHalf: null,
    });
  });

  it('offers no injury, the 1st or the 2nd half: nobody is injured in the break', () => {
    expect(INJURY_CHOICES.map(c => c.value)).toEqual(['none', '1st', '2nd']);
  });

  it('reads the choice back from what is stored', () => {
    expect(injuryOf(null)).toBe('none');
    expect(injuryOf(1)).toBe('1st');
    // An injury at half-time stored before is the 2nd half: he did not come out for it
    expect(injuryOf(2)).toBe('2nd');
  });
});

describe('Halves in the wizard: a switch of team', () => {
  it('the 1st half stays with the team, the other team gets the 2nd', () => {
    expect(switchedHalves([h(DEF), h(MID)])).toEqual({
      first: [h(DEF), null],
      second: [null, h(DEF)],
    });
  });
});
