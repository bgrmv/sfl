import { plural } from '@shared/i18n';
import type { CaptainsTexts } from './en';

export const LV: CaptainsTexts = {
  title: 'Kapteiņi',
  lead: n => `Kapteiņu skaits: ${n} · skaita tikai publicētās spēles`,
  leadLong: n =>
    `Kapteiņu skaits: ${n} · kapteinis draftā izvēlas komandu un vada to · skaita tikai publicētās spēles`,
  compare: 'Salīdzināt',
  view: 'Skats',
  views: { cards: 'Kartītes', table: 'Tabula', calendar: 'Kalendārs' },
  next: {
    title: day => `Nākamā sestdiena · ${day}`,
    tournament: 'Kapteiņu turnīrs',
    stage: (game, games) => `Regulārais posms, ${game}.\u00A0spēle no ${games}`,
    playoff: 'Izslēgšanas spēles',
    regularTitle: (game, games) =>
      `Nākamā sestdiena · regulārais posms, ${game}.\u00A0spēle no ${games}`,
    playoffTitle: 'Nākamā sestdiena · izslēgšanas spēles',
    champion: name => `Uzvara kapteiņu turnīrā: ${name}`,
    unknown: names =>
      `Kalendāra vārdi, kuriem nav atbilstoša spēlētāja: ${names}. Viņu spēles netiek piedāvātas.`,
    pairs: 'Ieteiktie nākamās sestdienas kapteiņi',
    versus: 'pret',
    pairsHint:
      'Vispirms ir kalendāra pāri tā secībā; drafti izvēlēti tā, lai pēc iespējas mazāk kapteiņu divreiz pēc kārtas spēlētu vienā un tajā pašā draftā. Organizators pāri izvēlas spēles vednī, kur neatnākušie kapteiņi ir izlaisti.',
  },
  oneSeason: 'Pa vienai sezonai',
  oneSeasonText: 'Izvēlieties sezonu, lai redzētu, kuri kapteiņi ir tikušies.',
  show: season => `Rādīt ${season}`,
  loadingGames: 'Ielādējam spēles…',
  nobody: 'Kapteiņu nav',
  nobodyText: 'Šajā sezonā publicētu spēļu ar kapteiņiem nav.',
  calendar: {
    title: season => `Turnīra kalendārs, ${season}`,
    failed: 'Spēles neizdevās ielādēt',
    failedText: 'Kalendāru veido no spēlēm. Mēģiniet vēlreiz pēc minūtes.',
    approximate: 'Aptuveni, mainās katru nedēļu.',
    approximateText:
      'Nākamās spēles ir prognoze pēc aizvadītajām, nevis spēļu grafiks: tām ir secība, bet nav datuma. Izlaista nedēļa vai cits pāris rindu pabīda.',
    skipped: days => `Spēles nav: ${days}.`,
    left: (saturdays, games, withPlayoff) =>
      `Sezonā atlikušās sestdienas: ${saturdays}. Turnīrā atlikušās spēles${withPlayoff ? ' kopā ar izslēgšanas spēlēm' : ''}: ${games}.`,
    short: n =>
      `Sestdienu nepietiks ${n} ${plural('lv', n, { zero: 'spēlēm', one: 'spēlei', other: 'spēlēm' })}.`,
    caption:
      'Kapteiņu turnīra spēles pēc kārtas: aizvadītās ar rezultātu, pēc tam prognoze',
    game: 'Spēle',
    result: 'Rez.',
    late: 'var neiekļauties',
    planned: 'kalendārs',
    forecast: 'prognoze',
    thenPlayoff: games =>
      `Pēc tam izslēgšanas spēles, to skaits: ${games}. Pāri ir atkarīgi no vietām pēc regulārā posma.`,
    hint: 'Kalendārs: pāris ir organizatora kalendārā. Prognoze: kapteiņi, kuri tikušies visretāk. Var neiekļauties sezonā: sestdienu ir mazāk nekā spēļu.',
  },
  ranking: {
    title: season => `Kurš uzvar biežāk, ${season}`,
    titleLong: season => `Kapteiņi pēc uzvaru procenta, ${season}`,
    loading: 'Ielādējam kapteiņus…',
    noMatch: 'Neviens kapteinis nav atrasts',
    noMatchText: 'Šajā sezonā filtriem neatbilst neviens kapteinis.',
    clear: 'Notīrīt filtrus',
    none: 'Kapteiņu vēl nav',
    noneText: next =>
      `Kapteiņi parādīsies šeit pēc pirmās publicētās spēles. ${next}`,
    allGames: 'Līgas spēles',
    caption: 'Kapteiņu tabula',
    captain: 'Kapteinis',
    winRate: 'Uzvaru %',
    bestStreak: 'Garākā sērija',
    ledShort: n =>
      `uzvaru procents · kā kapteinim ${n} ${plural('lv', n, { zero: 'spēļu', one: 'spēle', other: 'spēles' })}`,
    drafts: (first, second, pm) =>
      `1. drafts ${first} · 2. drafts ${second} · +/\u2060−\u00A0${pm}`,
    streak: n => `Garākā sērija ${n}`,
    hint: 'Uzvaru procents ir uzvaras, dalītas ar spēlēm, kurās spēlētājs bija kapteinis. Kapteiņi, kuriem ir mazāk par 5 spēlēm, ir aiz pārējiem. Visi skaitļi ir par spēlēm kapteiņa lomā; drafti un +/− ir pieejami tikai par atsevišķu sezonu.',
    byWinRate: 'Kapteiņi pēc uzvaru procenta',
    fewer: n => `Mazāk par ${n} spēlēm kapteiņa lomā`,
    record: (won, draws, lost) =>
      `uzvaras:\u00A0${won}, neizšķirti:\u00A0${draws}, zaudējumi:\u00A0${lost}`,
    won: 'uzvaru',
  },
  fields: {
    games: 'Spēles',
    wins: 'Uzvaras',
    draws: 'Neizšķirti',
    losses: 'Zaudējumi',
    winRate: 'Uzvaru %',
    first: 'Spēles 1. draftā',
    second: 'Spēles 2. draftā',
  },
  pairs: {
    title: season => `Savstarpējās spēles, ${season}`,
    met: (closed, total, games) =>
      `Pāri, kas tikušies regulārajā posmā (pirmajās ${games} spēlēs): ${closed} no ${total}.`,
    entrants: (n, playoff) =>
      `Dalībnieku skaits: ${n}; ${playoff ? `izslēgšanas spēlēs iekļūst labākie ${playoff}` : 'turnīrā uzvar tas, kuram ir vairāk uzvaru'}.`,
    caption: 'Katrs kapteiņu pāris vienreiz: rindas kapteiņa iznākumi',
    captionAll: 'Katra kapteiņa iznākumi pret visiem pārējiem kapteiņiem',
    toPlay: 'nav spēlēts',
    list: 'Pāri, kas ir tikušies',
    hint: 'Pa kreisi norādītā kapteiņa uzvaras–neizšķirti–zaudējumi pēc regulārā posma rezultātiem. Dzeltens: vadībā ir kreisais; sarkana kontūra: vadībā ir otrs.',
    hintAll:
      'Rindas kapteiņa uzvaras–neizšķirti–zaudējumi pret kolonnas kapteini pēc regulārā posma rezultātiem. Dzeltens: rindas kapteinis ir vadībā, jo spilgtāk, jo pārliecinošāk. Kontūra: rindas kapteinis ir iedzinējos. Punkts: pāris vēl nav ticies.',
  },
  playoff: {
    title: 'Izslēgšanas spēles',
    undecided: '?',
    today: 'Izslēgšanas spēles, ja regulārais posms beigtos šodien',
    winner: 'Uzvarētājs',
    champion: 'Čempions',
    hint: 'Pēc regulārā posma 8 labākie pēc uzvaru procenta spēlē ceturtdaļfinālus, pusfinālus un finālu, katrā viena spēle: 1–8, 4–5, 2–7, 3–6. Ja spēle beidzas neizšķirti, tālāk iet tas, kuram regulārajā posmā bija augstāka vieta.',
  },
};
