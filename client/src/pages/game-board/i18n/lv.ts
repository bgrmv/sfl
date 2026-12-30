import { plural } from '@shared/i18n';
import type { GamePageTexts } from './en';

export const LV: GamePageTexts = {
  path: 'Navigācijas ceļš',
  games: 'Spēles',
  failed: 'Spēli neizdevās ielādēt',
  failedText: 'Serveris neatbildēja. Mēģiniet vēlreiz pēc minūtes.',
  again: 'Mēģināt vēlreiz',
  lead: (date, season) => `${date} · ${season} sezona`,
  wizard: 'Atvērt vednī',
  edit: 'Labot',
  notPlayed: (a, b) => `Spēle vēl nav notikusi. Kapteiņi: ${a} un ${b}`,
  allGames: 'Visas spēles',
  unpublished:
    'Nav publicēta: reitingos netiek ieskaitīta, un apmeklētāji šo spēli neredz.',
  empty: 'Tukša spēle',
  emptyText: 'Vēl nekas nav aizpildīts. Apmeklētāji šo spēli neredz.',
  weekOff: 'Šonedēļ spēles nav',
  weekOffText: 'Šajā sestdienā spēle nenotika.',
  notFound: 'Spēle nav atrasta',
  notFoundText: 'Šajā sestdienā spēles vēl nav.',
  drafts: ['Pirmais drafts', 'Otrais drafts'],
  halves: ['1. puslaiks', '2. puslaiks'],
  why: name => `Kāpēc MVP: ${name}`,
  sections: {
    facts: 'Ar ko spēle izceļas',
    forecast: 'Prognoze',
    reality: 'Prognoze un realitāte',
    course: 'Spēles gaita',
    score: 'Rezultāta gaita',
    kinds: 'Vārtu veidi',
    duel: 'Kapteiņu duelis',
    map: 'Sastāvu karte',
    squads: 'Drafts un sastāvi',
    story: 'Spēles stāsts',
    tags: 'Tagi',
    fans: n => `Līdzjutēji · ${n}`,
    media: 'Foto un video',
    comments: 'Komentāri',
  },
  friendly:
    'Draudzības spēle: tās vārti, punkti un rezultāts līgas ieskaitē netiek ņemti vērā.',
  noOrder: 'Šai spēlei vārtu secība nav pierakstīta.',
  mapHint:
    'Pludmales laukums Jūrmalā: ziemeļu pusē ir jūra, dienvidu pusē – kāpas.',
  players: n =>
    `${n} ${plural('lv', n, { zero: 'spēlētāju', one: 'spēlētājs', other: 'spēlētāji' })}`,
  captain: 'Kapteinis',
  pick: n => `${n}. izvēle`,
  fan: 'Līdzjutējs',
  invited: 'Uzaicināts',
  photos: 'Visi šīs spēles foto',
  writtenBy: name => `Autors: ${name}`,
  less: 'Rādīt mazāk',
  whole: 'Lasīt visu stāstu',

  kinds: {
    goal: 'Ar kāju',
    head: 'Ar galvu',
    penalty: 'Pendele',
    own: 'Autogols',
  },
  kind: {
    goal: 'vārti',
    head: 'vārti ar galvu',
    penalty: 'pendele',
    own: 'autogols',
  },
  scored: {
    foot: n =>
      `${n} ${plural('lv', n, { zero: 'vārtu', one: 'vārti', other: 'vārti' })}`,
    head: n => `${n} ar galvu`,
    penalty: n => `${n} no pendeles`,
    own: n =>
      `${n} ${plural('lv', n, { zero: 'autogolu', one: 'autogols', other: 'autogoli' })}`,
  },
  facts: {
    comeback: score => `Uzvara, atspēlējoties no ${score}`,
    leadChanged: n =>
      `Līderis mainījās ${n} ${plural('lv', n, { zero: 'reižu', one: 'reizi', other: 'reizes' })}`,
    inRow: n =>
      `${n} ${plural('lv', n, { zero: 'vārtu', one: 'vārti', other: 'vārti' })} pēc kārtas`,
    cleanSheet: 'Bez ielaistiem vārtiem',
  },
  injury: {
    1: 'Trauma 1. puslaikā',
    2: 'Trauma pārtraukumā vai 2. puslaikā',
  },
  firstGoal: 'Pirmie vārti',
  winningGoal: 'Uzvaras vārti',
  assist: 'rez.\u00A0piespēle:',
  assists: 'rez.\u00A0piespēles:',
  with: 'piedalījās:',
  afterHeader: kind => `${kind} pēc sitiena ar galvu`,
  lastTouch: 'pēdējais pieskāriens:',
  fouled: 'pārkāpums pret:',
  legend: {
    goal: 'Vārti',
    head: 'Vārti ar galvu ×2',
    headText: 'visur skaitās dubulti',
    penalty: 'Pendele',
    assist: 'Rezultatīva piespēle',
    penaltyText: '+1, pēc sitiena ar galvu +2',
    assistText:
      '+1 piespēles autoram, ×2 pirms vārtiem ar galvu; arī par pēdējo pieskārienu pirms autogola un spēlētājam, pret kuru pārkāpa noteikumus',
    own: 'Autogols',
    ownText: 'skaitās pretiniekam, autoram −1; pēc sitiena ar galvu divkārt',
    ownTextAncient:
      'skaitās pretiniekam, autors punktus nesaņem; pēc sitiena ar galvu skaitās divkārt',
  },
  scoredWinning: 'uzvaras vārti',
  leader: {
    goals: 'Līderis pēc vārtiem',
    assists: 'Līderis pēc rezultatīvajām piespēlēm',
    both: 'Līderis pēc vārtiem un rezultatīvajām piespēlēm',
  },
  transfer: [
    'Mainīja komandu · šeit 1. puslaikā',
    'Mainīja komandu · šeit 2. puslaikā',
  ],
};
