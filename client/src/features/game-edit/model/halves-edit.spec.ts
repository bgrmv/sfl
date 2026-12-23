import { EnumPlayerPosition, type RowHalves } from '@sfl/schemas';
import {
  INJURY_CHOICES,
  halvesFixes,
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

describe('Halves in the wizard: one position for each half (P-07, P-08)', () => {
  const row = (
    id: string,
    teamId: string,
    halves: RowHalves,
    more: { isDual?: boolean; injuredInHalf?: 1 | 2 | null } = {},
  ) => ({ id, playerId: id.split(':')[0], teamId, halves, ...more });

  it('a transfer with both halves in both rows: the 1st row keeps the 1st, the 2nd row the 2nd', () => {
    const rows = [
      row('p:a', 'a', [h(FWD), h(FWD)], { isDual: true }),
      row('q:a', 'a', [h(DEF), h(DEF)]),
      row('p:b', 'b', [h(MID), h(DEF)], { isDual: true }),
    ];
    expect(halvesFixes(rows)).toEqual([
      { id: 'p:a', halves: [h(FWD), null] },
      { id: 'p:b', halves: [null, h(DEF)] },
    ]);
  });

  it('a transfer split right is left as it is, whichever row comes first', () => {
    const rows = [
      row('p:b', 'b', [null, h(MID)], { isDual: true }),
      row('p:a', 'a', [h(FWD), null], { isDual: true }),
    ];
    expect(halvesFixes(rows)).toEqual([]);
  });

  it('a transfer row saved before the halves plays its own half only', () => {
    const rows = [
      { id: 'p:a', playerId: 'p', teamId: 'a', isDual: true, position: FWD },
      { id: 'p:b', playerId: 'p', teamId: 'b', isDual: true, position: FWD },
    ];
    expect(halvesFixes(rows)).toEqual([
      { id: 'p:a', halves: [h(FWD), null] },
      { id: 'p:b', halves: [null, h(FWD)] },
    ]);
  });

  it('injured in the 1st half: the 2nd half is not played', () => {
    const rows = [
      row('p:a', 'a', [h(DEF), h(DEF)], { injuredInHalf: 1 }),
      row('q:a', 'a', [h(DEF), h(DEF)], { injuredInHalf: 2 }),
      row('r:a', 'a', [h(MID), null], { injuredInHalf: 1 }),
    ];
    expect(halvesFixes(rows)).toEqual([{ id: 'p:a', halves: [h(DEF), null] }]);
  });

  it('the injury of a transfer row keeps its one half', () => {
    expect(setInjury([h(DEF), null], 'none', true).halves).toEqual([
      h(DEF),
      null,
    ]);
    expect(setInjury([null, h(DEF)], '2nd', true)).toEqual({
      halves: [null, h(DEF)],
      injuredInHalf: 2,
    });
  });
});
