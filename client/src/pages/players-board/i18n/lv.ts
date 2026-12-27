import { plural } from '@shared/i18n';
import type { StatsTexts } from './en';

export const LV: StatsTexts = {
  players: 'Spēlētāji',
  statistics: 'Statistika',
  lead: (players, games, period) => `${players} · ${games} · ${period}`,
  publishedOnly: 'tikai publicētās spēles',
  allNumbers: 'Visi skaitļi statistikā',
  compare: 'Salīdzināt',
  season: 'Sezona',
  scopes: { season: 'Sezona', career: 'Karjera' },
  games: 'Spēles',
  position: 'Pozīcija',
  anyPosition: 'Jebkura pozīcija',
  captains: 'Kapteiņi',
  captain: 'Kapteinis',
  activeOnly: 'Tikai aktīvie',
  search: 'Meklēt',
  searchHint: 'Vārds vai numurs',
  view: 'Skats',
  views: { table: 'Tabula', cards: 'Kartītes' },
  peopleHint:
    'Vispirms tie, kuri spēlējuši vairāk. Forma: pēdējo piecu spēļu iznākumi, jaunākais pa labi. Rādīta pamatpozīcija; ja tā nav norādīta – tā, kurā spēlēts visbiežāk.',
  scoring: 'Punktu sistēma:',
  onlySystem: 'vienīgā sistēma pirms S26/27 sezonas',
  compareSystems: 'salīdzināt sistēmas',
  rankingHint:
    'Zīme pie vietas rāda, kā tā mainījusies kopš iepriekšējās spēles: ▲ uz augšu, ▼ uz leju, – bez izmaiņām, JAUN. – iepriekš vietas nebija. AG ir autogoli. Bilance ir iznākums skaitļos: uzvara +1, neizšķirts 0, zaudējums −1. Forma: pēdējie pieci iznākumi, U – uzvara, N – neizšķirts, Z – zaudējums, ✚ – trauma. Vietu skaita starp redzamajiem spēlētājiem: ar filtru „Tikai aktīvie” – starp tiem, kuri spēlējuši pēdējā pusgadā. Visi skaitļi ir pēc virs tabulas izvēlētās punktu sistēmas; sezonām pirms S26/27 ir tikai vecā.',
  showing: (shown, all) => `Parādīti ${shown} no ${all}`,
  showMore: 'Rādīt vairāk',
  loadingPlayers: 'Notiek spēlētāju ielāde…',
  playersFailed: 'Spēlētājus neizdevās ielādēt',
  noAnswer: 'Serveris neatbildēja.',
  again: 'Mēģināt vēlreiz',
  noMatch: 'Neviens spēlētājs nav atrasts',
  noMatchText: 'Mainiet meklējamo tekstu vai filtrus.',
  showEveryone: 'Rādīt visus',
  none: 'Spēlētāju vēl nav',
  noneText: next =>
    `Tabula parādīsies šeit pēc pirmās publicētās spēles. ${next}`,
  showAllTime: 'Rādīt visas sezonas',
  sections: {
    FWD: { name: 'Uzbrucēji', all: n => `Visi uzbrucēji: ${n}` },
    MID: { name: 'Pussargi', all: n => `Visi pussargi: ${n}` },
    DEF: { name: 'Aizsargi', all: n => `Visi aizsargi: ${n}` },
    GK: { name: 'Vārtsargi', all: n => `Visi vārtsargi: ${n}` },
    None: {
      name: 'Bez pozīcijas',
      all: n => `Visi bez pozīcijas: ${n}`,
    },
  },
  words: {
    games: n =>
      plural('lv', n, { zero: 'spēļu', one: 'spēle', other: 'spēles' }),
    goals: n =>
      plural('lv', n, { zero: 'vārtu', one: 'vārti', other: 'vārti' }),
    assists: n =>
      plural('lv', n, {
        zero: 'rez. piespēļu',
        one: 'rez. piespēle',
        other: 'rez. piespēles',
      }),
    points: n =>
      plural('lv', n, { zero: 'punktu', one: 'punkts', other: 'punkti' }),
  },
  leaders: {
    byPoints: 'Līderi pēc punktiem',
    place: 'Vieta',
    sharing: names => `Tā pati vieta un tikpat punktu: ${names}`,
    byNumber: 'Labākie pēc viena rādītāja',
    plusMinus: 'Labākais +/−',
    more: n => `un vēl ${n}`,
  },
  ranking: 'Spēlētāju tabula',
  linesHint:
    'Zem vārda: spēles, vārti + rezultatīvas piespēles, tad +/−. Visi skaitļi ir tabulā.',
  gameOf: (game, season) => `${season ? `${season} ` : ''}${game}. spēle`,
  draft: 'melnraksts',
  off: {
    from: (game, season) => `No ${season ? `${season} ` : ''}${game}. spēles`,
    to: (game, season) => `Līdz ${season ? `${season} ` : ''}${game}. spēlei`,
    min: n =>
      `Vismaz ${n} ${plural('lv', n, { zero: 'spēļu', one: 'spēle', other: 'spēles' })}`,
    inactive: 'Arī neaktīvie',
    position: code => `Pozīcija ${code}`,
    remove: filter => `Noņemt filtru: ${filter}`,
  },
  settings: 'Iestatījumi',
  filters: 'Filtri',
  activeFilters: 'Ieslēgtie filtri',
  points: 'Punkti',
  system: 'Sistēma',
  aboutSystem: {
    Ancient: 'Par veco sistēmu',
    Positional: 'Par jauno sistēmu',
  },
  rule: {
    Ancient:
      'Vecā sistēma: vārti un rezultatīvas piespēles; +/− un bilance ir atsevišķi.',
    Positional:
      'Jaunā sistēma: vārti un rezultatīvas piespēles, kā arī bonuss vai sods par iznākumu atkarībā no pozīcijas.',
  },
  fromSeason: 'Jaunā sistēma ir spēkā no S26/27 sezonas.',
  mixed: (counted, games) =>
    `Šeit ieskaitītas tikai spēles no S26/27 sezonas: ${counted} no ${games}.`,
  mode: 'Kuras spēles',
  numbers: 'Skaitļi',
  values: { total: 'Kopā', game: 'Vidēji spēlē' },
  aboutValues: 'Par kopsummu un vidējo spēlē',
  valuesHint:
    'Kopā: summa par izvēlētajām spēlēm. Vidēji spēlē: katrs skaitlis dalīts ar aizvadīto spēļu skaitu, vieta – pēc punktiem spēlē.',
  drafts: 'Melnraksti',
  aboutDrafts: 'Par melnrakstiem',
  draftsHint:
    'Ieskaitīt arī nepublicētās spēles: priekšskatījums organizatoriem. Līgas tabulā ir tikai publicētās spēles.',
  preview: 'Priekšskatījums.',
  previewText: games =>
    `Ieskaitītas arī nepublicētās spēles: ${games}. Šī nav oficiālā tabula.`,
  minGames: 'Min. spēļu skaits',
  aboutMin: 'Par mazāko spēļu skaitu',
  minHint: n => `Tabulā nav to, kuriem spēļu skaits ir mazāks par ${n}.`,
  minHintZero:
    'Tabulā nav to, kuri aizvadījuši mazāk spēļu; ar 0 redzami visi.',
  from: 'No',
  to: 'līdz',
  firstGame: 'Pirmā spēle',
  lastGame: 'Pēdējā spēle',
  allGames: 'Visas spēles',
  mainPosition: 'Pamatpozīcija',
  all: 'Visas',
  aboutCaptains: 'Par kapteiņiem',
  captainsHint:
    'Tie, kuri šajā periodā bija kapteiņi vismaz vienā spēlē; ja ieslēgti melnraksti, skaita arī tos.',
  rules: 'Noteikumi',
  howPoints: 'Kā skaita punktus',
  codex: 'Kodekss',
  statsFailed: 'Statistiku neizdevās ielādēt',
  statsFailedText: 'Serveris neatbildēja. Mēģiniet vēlreiz pēc minūtes.',
  loadingStats: 'Notiek statistikas ielāde…',
  noFit: 'Mainiet meklējamo tekstu, spēles vai filtrus.',
  caption: (system, period) => `Spēlētāju tabula. ${system}, ${period}`,
  columns: {
    place: 'Vieta',
    placeHint:
      'Vieta: pēc izvēlētās sistēmas punktiem, ja punktu skaits ir vienāds, vieta ir kopīga',
    picture: 'Attēls',
    player: 'Spēlētājs',
    number: 'Numurs',
    games: 'Spēles',
    total: 'Kopā',
    head: 'Ar galvu',
    strength: 'Spēks',
    strengthHint: 'Sagaidāmie punkti spēlē: uz tiem balstās spēles prognoze',
  },
  tableHint:
    'Skaita tikai publicētās spēles. Mazā zīme pie punktiem rāda, kā vieta mainījusies kopš iepriekšējās spēles: ▲ uz augšu, ▼ uz leju, JAUN. – iepriekš vietas nebija. Forma: pēdējie pieci iznākumi, U – uzvara, N – neizšķirts, Z – zaudējums, ✚ – trauma. Vieta ir atkarīga no punktiem: ja punktu skaits ir vienāds, vieta ir kopīga, un nākamā ieskaita visus augstāk esošos (1, 2, 2, 4). Meklēšana vietu nemaina.',
};
