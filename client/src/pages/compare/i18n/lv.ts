import type { CompareTexts } from './en';

export const LV: CompareTexts = {
  title: 'Salīdzinājums',
  lead: 'Divi spēlētāji blakus: skaitļi, forma un spēles, kurās viņi bija vienā komandā vai viens pret otru.',
  swap: 'Samainīt vietām',
  who: 'Ko salīdzināt',
  modes: { players: 'Spēlētāji', captains: 'Kapteiņi' },
  side: {
    players: letter => `Spēlētājs ${letter}`,
    captains: letter => `Kapteinis ${letter}`,
  },
  absent: (names, season, captains) =>
    `${names}: ${captains ? 'kapteiņa lomā spēļu nav' : 'spēļu nav'} (${season || 'visas sezonas'}), tāpēc parādīts kāds cits.`,
  numbers: 'Skaitļi',
  captainResults: 'Rezultāti kapteiņa lomā',
  caption: {
    players: 'Divu spēlētāju skaitļi',
    captains: 'Divu kapteiņu rezultāti',
  },
  accentHint:
    'Labākais skaitlis katrā rindā ir izcelts; ja skaitļi ir vienādi, nav izcelts neviens.',
  form: 'Forma',
  captainForm: 'Forma kapteiņa lomā',
  together: 'Kopā un viens pret otru',
  captainsMeet: 'Kapteiņi viens pret otru',
  against: 'Viens pret otru',
  oneTeam: 'Vienā komandā',
  winsOf: name => `Uzvaras: ${name}`,
  wins: 'Uzvaras',
  draws: 'Neizšķirti',
  games: 'Spēles',
  losses: 'Zaudējumi',
  lastGames: 'Pēdējās spēles',
  lastHint:
    'Pēc spēles rezultāta; pirmā ir tā spēlētāja komanda, kurš norādīts pa kreisi. Spēles, kurās kāds no abiem mainīja komandu, neskaita.',
  wonBy: name => `Uzvara: ${name}`,
  draw: 'Neizšķirts',
  sameTeam: {
    won: 'Vienā komandā, uzvara',
    draw: 'Vienā komandā, neizšķirts',
    lost: 'Vienā komandā, zaudējums',
  },
  twoNeeded: {
    players: 'Vajadzīgi divi spēlētāji',
    captains: 'Vajadzīgi divi kapteiņi',
  },
  twoNeededText:
    'Spēlētāji parādās sarakstos, kad viņiem sezonā ir publicētas spēles. Izvēlieties citu sezonu.',
  failed: 'Šo daļu neizdevās ielādēt',
  failedText: 'Serveris neatbildēja. Mēģiniet vēlreiz pēc minūtes.',
  again: 'Mēģināt vēlreiz',
  rows: {
    gamesAsCaptain: 'Spēles kapteiņa lomā',
    winRate: 'Uzvaru procents',
    winRateFirst: 'Uzvaru %, 1.\u00A0drafts',
    winRateSecond: 'Uzvaru %, 2.\u00A0drafts',
    goalsFor: 'Gūtie vārti spēlē',
    goalsAgainst: 'Ielaistie vārti spēlē',
    goalDifference: 'Vārtu starpība',
    bestStreak: 'Garākā uzvaru sērija',
  },
  bars: {
    measure: 'Rādītājs',
    better: 'labāk',
    noGames: 'nav spēļu',
    level: 'vienādi',
    less: 'jo mazāk, jo labāk',
    hint: 'Labākais skaitlis ir pasvītrots.',
    below: 'Tukša josla nozīmē skaitli zem nulles.',
  },
  summary: {
    level: 'Punktu un vārtu skaits ir vienāds.',
    byGoals: (name, goals) =>
      `Punktu skaits ir vienāds, pēc vārtiem vadībā ${name}: +${goals}.`,
    byPoints: (name, points) =>
      `Pēc punktiem vadībā ${name}: +${points}, vārtu skaits ir vienāds.`,
    both: (name, points, goals) => `Vadībā ${name}: +${points} un +${goals}.`,
    split: (first, points, second, goals) =>
      `Pēc punktiem vadībā ${first}: +${points}, pēc vārtiem – ${second}: +${goals}.`,
    perGame: name => `${name} ir vadībā pēc punktiem spēlē.`,
    has: (name, games) => `${name} –\u00A0${games}`,
    few: (people, captains) =>
      `${captains ? 'Spēles kapteiņa lomā' : 'Spēles'}: ${people}; spriest vēl ir par agru.`,
    sameRate: rate => `Uzvaru procents kapteiņa lomā ir vienāds: ${rate}.`,
    rate: (name, rate, other) =>
      `Pēc uzvaru procenta kapteiņa lomā vadībā ${name}: ${rate} pret ${other}.`,
    notMet: 'Kā kapteiņi viņi vēl nav tikušies.',
    levelMeetings: games =>
      `Savstarpējās spēlēs ir līdzsvars, spēļu skaits: ${games}.`,
    leadsMeetings: (name, won, lost) =>
      `Savstarpējās spēlēs vadībā ${name}: ${won}–${lost}.`,
  },
  systems: {
    title: 'Divas sistēmas blakus',
    lead: 'Ko skaita katrā reitingā. Lielākoties punkti ir vienādi; atšķirību rada spēles iznākums un autogoli.',
    onlyDifferences: 'Rādīt tikai atšķirības',
    ancientDefault: 'Vecā sistēma (galvenā)',
    ancientText: 'Tikai paša spēlētāja punkti; spēles iznākums tos nemaina.',
    read: 'Kā skaita punktus',
    positionalText:
      'Pieskaita bonusu vai sodu par iznākumu atkarībā no pozīcijas. Tā ir spēkā tikai no S26/27 sezonas: agrākajās sezonās pozīciju nebija, un tās skaita tikai pēc vecās sistēmas.',
    now: 'Tabulās punktus skaita pēc sistēmas:',
    caption: 'Abu punktu sistēmu rādītāji',
    metric: 'Rādītājs',
    tag: 'Atšķirība',
    same: 'vienādi',
    differs: 'atšķiras',
    tryIt: 'Piemērs: viena un tā pati spēle abās sistēmās',
    game: 'Aizsargam ir 1 rezultatīva piespēle, bet vārtu nav. Viņa komanda uzvarēja.',
    outcome: (ancient, positional, lost) =>
      `Aizsargs, kuram ir tikai viena rezultatīva piespēle, vecajā sistēmā saņem ${ancient}, bet jaunajā pēc uzvaras ${positional}. Pēc zaudējuma būtu ${lost}.`,
    rows: {
      foot: 'Vārti ar kāju',
      head: 'Vārti ar galvu',
      penalty: 'Vārti no pendeles',
      penaltyHead: 'Pendele pēc sitiena ar galvu',
      assist: 'Rezultatīva piespēle',
      assistHead: 'Rezultatīva piespēle pirms vārtiem ar galvu',
      own: 'Autogols',
      ownHead: 'Autogols pēc sitiena ar galvu',
      result: position => `Uzvara / zaudējums, ${position}`,
      draw: 'Neizšķirts, jebkura pozīcija',
    },
  },
};
