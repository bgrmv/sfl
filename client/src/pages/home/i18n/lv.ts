import { plural } from '@shared/i18n';
import type { HomeTexts } from './en';

const years = (n: number) =>
  `${n} ${plural('lv', n, { zero: 'gadu', one: 'gads', other: 'gadi' })}`;

export const LV: HomeTexts = {
  title: 'SFL, amatieru futbola līga',
  last: {
    title: 'Pēdējā spēle',
    score: (a, scoreA, scoreB, b) =>
      `${a}, rezultāts ${scoreA}:${scoreB}, ${b}`,
    noGoals: 'Bez vārtiem',
    open: 'Atvērt spēli',
    failed: 'Spēles neielādējās',
    later: 'Atveriet lapu vēlreiz nedaudz vēlāk.',
    loading: 'Ielādējam pēdējo spēli…',
    empty: 'Publicētu spēļu vēl nav',
    emptyText: 'Šeit parādīsies pēdējās spēles rezultāts, vārti un MVP.',
  },
  next: {
    title: day => `Nākamā sestdiena · ${day}`,
    link: 'Kapteiņi',
    skipped: 'Šajā sestdienā spēles nebūs',
    empty:
      'Šeit parādīsies abi sestdienas kapteiņi, kad pēc kapteiņu turnīra varēs ieteikt pāri.',
    regular: (game, games) => `Regulārā posma ${game}. spēle no ${games}`,
    playoff: 'Izslēgšanas spēles',
  },
  season: {
    title: (season, played, total) =>
      `${season}: ${plural('lv', played, { zero: 'aizvadītas', one: 'aizvadīta', other: 'aizvadītas' })} ${played} no ${total} sestdienām`,
    label: 'Sezonas sestdienas',
    link: 'Visas spēles',
    wins: n =>
      `${n} ${plural('lv', n, { zero: 'uzvaru', one: 'uzvara', other: 'uzvaras' })}`,
    marks: {
      yellow: 'Dzelteno uzvaras:',
      red: 'Sarkano uzvaras:',
      draw: 'Neizšķirti:',
      waiting: 'Nav publicētas:',
      skipped: 'Bez spēles:',
      next: 'Nākamā sestdiena',
    },
  },
  loading: 'Notiek ielāde…',
  top: {
    title: 'Sezonas labākie',
    link: 'Statistika',
    empty:
      'Šeit parādīsies pieci spēlētāji ar visvairāk punktiem, kad būs publicētas pirmās spēles.',
  },
  runs: {
    title: 'Uzvaru sērijas',
    link: 'Spēlētāji',
    wins: n =>
      `${n} ${plural('lv', n, {
        zero: 'uzvaru',
        one: 'uzvara',
        other: 'uzvaras',
      })} pēc kārtas`,
    empty:
      'Šeit parādīsies tie, kuri uzvarējuši divās vai vairāk spēlēs pēc kārtas, kad būs publicētas pirmās spēles.',
  },
  captains: {
    title: 'Kapteiņi',
    link: 'Kapteiņi',
    record: (won, drawn, lost) =>
      `uzvaras: ${won}, neizšķirti: ${drawn}, zaudējumi: ${lost}`,
    empty:
      'Šeit parādīsies kapteiņi, kuri uzvar biežāk par citiem, kad būs publicētas pirmās spēles.',
    few: '– mazāk nekā 5 spēles kā kapteinim, vietas vēl nav',
  },
  before: { title: 'Iepriekšējās spēles', link: 'Visas spēles' },
  photos: { title: 'Jaunākās fotogrāfijas', link: 'Albums' },
  explore: {
    title: 'Ko vēl apskatīt',
    pages: {
      '/rules': ['Noteikumi', 'Līgas kodekss'],
      '/scoring': ['Kā skaita punktus', 'Divas punktu sistēmas'],
      '/seasons': ['Sezonas', 'Balvas un slavas zāle'],
      '/captains': ['Kapteiņi', 'Kurš izvēlas pirmais'],
      '/media': ['Foto un video', 'Albums'],
      '/history': ['Vēsture', 'Kopš 1980. gada'],
    },
  },
  join: {
    label: 'Pievienoties',
    title: 'Pieslēdzieties un pielāgojiet vietni sev',
    text: 'Sasaistiet kontu ar savu spēlētāju, balsojiet par noteikumiem, norādiet dzimšanas dienu un saņemiet atgādinājumu pirms drafta.',
    signIn: 'Pieslēgties',
  },
  birthdays: {
    title: 'Dzimšanas dienas',
    failed: 'Dzimšanas dienas neielādējās',
    later: 'Atveriet lapu vēlreiz nedaudz vēlāk.',
    happy: name => `Daudz laimes dzimšanas dienā, ${name}!`,
    turnsToday: age => `Šodien aprit ${years(age)}.`,
    turns: age => `apritēs ${years(age)}`,
    tomorrow: 'Rīt',
    inDays: n =>
      `Pēc ${n} ${plural('lv', n, { zero: 'dienām', one: 'dienas', other: 'dienām' })}`,
    empty: 'Tuvākajos mēnešos dzimšanas dienu nav',
    emptyText:
      'Šeit parādīsies šī mēneša un nākamo trīs mēnešu dzimšanas dienas.',
    all: n => `Rādīt visas, ${n}`,
    less: 'Rādīt mazāk',
    own: 'Mana dzimšanas diena',
  },
};
