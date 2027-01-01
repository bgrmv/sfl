import { plural } from '@shared/i18n';
import type { GameTexts } from './en';

export const LV: GameTexts = {
  scorers: { own: 'autogols', head: 'ar\u00A0galvu', penalty: 'pend.' },
  comeback: score => `Uzvara, atspēlējoties no ${score}`,
  draw: 'Neizšķirts',
  cleanSheet: 'Bez ielaistiem vārtiem',
  looks: { 'new-year': 'Jaungada spēle' },
  noMvp: 'Bez MVP',
  stages: {
    next: {
      label: 'Nākamā',
      hint: 'Nākamā spēļu diena: spēle vēl nav izveidota',
    },
    later: {
      label: 'Spēles vēl nav',
      hint: 'Sestdiena pēc nākamās: spēle vēl nav izveidota',
    },
    missing: {
      label: 'Nav ieraksta',
      hint: 'Pagājusi sestdiena bez saglabātas spēles',
    },
    draft: {
      label: 'Melnraksts',
      hint: 'Tiek aizpildīta; kad izveidotājs apstiprinās, spēle nonāks pārbaudē',
    },
    review: {
      label: 'Tiek pārbaudīta',
      hint: 'Gaida cita cilvēka apstiprinājumu, pēc tā spēle tiks publicēta',
    },
    published: {
      label: 'Publicēta',
      hint: 'Tiek ieskaitīta reitingos; lai labotu, atsauciet publicēšanu',
    },
    skipped: {
      label: 'Izlaista',
      hint: 'Šonedēļ spēles nav, reitingos tā netiek ieskaitīta',
    },
  },
  mine: { turn: 'Jūsu kārta', finish: 'Jāpabeidz' },
  duel: {
    compared: (a, b) => `${a} un ${b}: salīdzinājums`,
    measure: 'Rādītājs',
    points: 'Punkti',
    captainPoints: 'Kapteiņa punkti',
    captainGames: 'Spēles kapteiņa lomā',
    winRate: 'Uzvaru % kapteiņa lomā',
    record: 'U · N · Z',
    form: 'Forma',
    streak: 'Garākā uzvaru sērija',
    level: 'Visas karjeras laikā kapteiņa punktu skaits ir vienāds',
    leads: (name, points) =>
      `Visas karjeras laikā ${name} ir priekšā par ${points} kapteiņa ${plural('lv', points, { zero: 'punktiem', one: 'punktu', other: 'punktiem' })}`,
    newcomer: name => `${name}: pirms šīs spēles nav publicētu spēļu.`,
    met: (times, draws) =>
      `Kā kapteiņi tikušies ${times} ${plural('lv', times, { zero: 'reižu', one: 'reizi', other: 'reizes' })}, neizšķirti: ${draws}`,
    firstMeeting: 'Abi kā kapteiņi tiekas pirmo reizi.',
    hint: 'Pēc publicētajām spēlēm, kas aizvadītas pirms šīs. Labākā vērtība ir treknrakstā, dzeltena un pasvītrota. Kapteiņa punkti ir punkti, ko spēlētājs guvis spēlēs, kurās vadīja komandu.',
  },
  forecast: {
    expected: 'Prognoze pirms spēles',
    real: 'Faktiski, pēc komandu punktiem',
    hint: 'Tas ir novērtējums, nevis likme: spēlētāju spēks pēc iepriekšējās sezonas un šīs sezonas spēlēm, kas aizvadītas agrāk. Ja sastāvi ir līdzvērtīgi, prognoze ir 50%.',
    points: (a, b) => `Sagaidāmie punkti: ${a} un ${b}`,
    made: (a, b) => `Gūtie punkti: ${a} un ${b}`,
    upset: 'Negaidīta uzvara',
    upsetText: percent => `Ancient prognoze uzvarētājam deva ${percent}.`,
    squadsTitle: 'Sastāvi pirms spēles',
    measure: 'Rādītājs',
    gap: n => `starpība ${n}`,
    squads: {
      points: 'Sagaidāmie punkti',
      goals: 'Gūtie vārti',
      conceded: 'Ielaistie vārti',
      plusMinus: 'Plus/mīnus',
      balance: 'Bilance',
    },
    squadsHint:
      'Vienā spēlē, pēc tām pašām spēlēm, no kurām veidota prognoze: punkti un vārti ir visas komandas, pārējais ir spēlētāju vidējais. Labākā vērtība ir treknrakstā, dzeltena un pasvītrota; mazāk ielaistu vārtu ir labāk.',
  },
};
