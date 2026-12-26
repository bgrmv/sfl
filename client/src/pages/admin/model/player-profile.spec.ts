import { describe, expect, it } from 'vitest';
import {
  adminPlayerRows,
  createBodyOf,
  EMPTY_PROFILE,
  patchBodyOf,
  profileOf,
} from './player-profile';

const fields = {
  nickname: ' Twin ',
  number: '14',
  name: 'Ivan',
  surname: 'Petrov',
  birthDate: '1991-03-02',
  note: ' The tall one ',
  position: 'DEF',
  positionDetail: 'SEA',
  startYear: '2014',
};

describe('the profile of a player in the admin area (S10.106)', () => {
  it('a saved player gives the fields: the person brings the name and the birth date', () => {
    expect(
      profileOf({
        nickname: 'Twin',
        number: 14,
        note: 'The tall one',
        position: 'DEF',
        positionDetail: 'SEA',
        startYear: 2014,
        user: { name: 'Ivan', surname: 'Petrov', birthDate: '1991-03-02' },
      }),
    ).toEqual({ ...fields, nickname: 'Twin', note: 'The tall one' });
    expect(profileOf({ nickname: 'Alone' })).toEqual({
      ...EMPTY_PROFILE,
      nickname: 'Alone',
    });
  });

  it('a new player sends only what is filled, the name and the surname always', () => {
    expect(createBodyOf(fields)).toEqual({
      nickname: 'Twin',
      number: 14,
      note: 'The tall one',
      position: 'DEF',
      positionDetail: 'SEA',
      startYear: 2014,
      user: { name: 'Ivan', surname: 'Petrov', birthDate: '1991-03-02' },
    });
    expect(
      createBodyOf({
        ...EMPTY_PROFILE,
        nickname: 'Kid',
        name: 'Ivan',
        surname: 'Petrov',
      }),
    ).toEqual({ nickname: 'Kid', user: { name: 'Ivan', surname: 'Petrov' } });
  });

  it('a change sends every field, so an emptied one is cleared', () => {
    expect(
      patchBodyOf({
        ...EMPTY_PROFILE,
        nickname: 'Twin',
        name: 'Ivan',
        surname: 'Petrov',
      }),
    ).toEqual({
      nickname: 'Twin',
      number: null,
      note: '',
      position: null,
      positionDetail: null,
      startYear: null,
      user: { name: 'Ivan', surname: 'Petrov', birthDate: null },
    });
  });

  it('the rows: everybody, the numbers of the season, zeros for who did not play', () => {
    const season = {
      totalGames: 5,
      totalGoals: 3,
      totalAssists: 2,
      totalMvp: 1,
      ancientRatingSystem: { totalPoints: 40 },
      positionalRatingSystem: { totalPoints: 33 },
    };
    const rows = adminPlayerRows(
      [
        {
          id: 'a',
          nickname: 'Twin',
          number: 14,
          note: 'The tall one',
          photo: 'avatars/admin',
          user: { name: 'Ivan', surname: 'Petrov', initials: 'IP' },
          metadata: { bySeason: { '2027': season } },
        },
        { id: 'b', nickname: 'New', user: 'u2' },
      ],
      2027,
      'Positional',
    );

    expect(rows[0]).toEqual({
      id: 'a',
      nickname: 'Twin',
      no: 14,
      person: 'Ivan Petrov',
      who: { name: 'Ivan', nickname: '', surname: 'Petrov' },
      picture: 'avatars/admin',
      letters: 'IP',
      deceased: false,
      archived: false,
      note: 'The tall one',
      games: 5,
      goals: 3,
      assists: 2,
      mvp: 1,
      pts: 33,
    });
    expect(rows[1]).toMatchObject({
      person: '',
      picture: null,
      letters: 'NE',
      games: 0,
      pts: 0,
      no: null,
    });
  });
});
