import type { ProfileTexts } from './en';

export const LV: ProfileTexts = {
  title: 'Mans profils',
  signedOut: 'Nepieciešama pieslēgšanās',
  signedOutText: 'Pieslēdzieties, lai redzētu savu profilu.',
  signIn: 'Pieslēgties',
  about: {
    title: 'Par mani',
    photo: 'Mans foto',
    googlePhoto: 'Izmantot manu Google foto',
    nicknameHint: 'Segvārds nav obligāts. Līgā segvārdi neatkārtojas.',
    from: service => `No ${service}`,
    readOnly: '(nevar mainīt):',
  },
  surname: {
    label: 'Mans uzvārds vietnē',
    choices: { show: 'Rādīt', hide: 'Slēpt' },
    seen: name =>
      `Visi jūs redz šādi: “${name}”. Organizatori vienmēr redz pilnu uzvārdu.`,
  },
  nickname: {
    label: 'Mans segvārds vietnē',
    choices: { show: 'Rādīt', hide: 'Slēpt' },
    seen: name =>
      `Paskaidrojumā pie jūsu vārda redzams: ${name}. Organizatori vienmēr redz segvārdu.`,
  },
  player: {
    title: 'Mans spēlētājs',
    linkedTo: 'Saistīts ar spēlētāju:',
    linked: 'Saistīts',
    open: 'Atvērt manu lapu',
    none: 'Konts nav saistīts ar spēlētāju. To sasaista administrators.',
  },
  signInCard: {
    title: 'Pieslēgšanās',
    linked: day => `sasaistīts: ${day}`,
    last: day => `pēdējā pieslēgšanās: ${day}`,
    none: 'Pagaidām nav sasaistīts neviens konts.',
    hint: 'Vienīgo pieslēgšanās veidu nevar atvienot. E-pasta adresi redz tikai organizatori.',
  },
  leave: {
    title: 'Dzēst manu kontu',
    admin:
      'Pirms aiziešanas administrators nodod lomu citam, lai līga nepaliktu bez administratora.',
    text: 'Jūsu vārds, e-pasta adrese un Google konts tiek dzēsti, un jūsu sesija tiek pārtraukta. Spēles un statistika paliek līgas vēsturē, komentāri – ar parakstu „Bijušais dalībnieks”.',
    deleting: 'Notiek dzēšana…',
    yes: 'Jā, dzēst manu kontu',
  },
  data: {
    title: 'Mani dati',
    text: 'Kas tiek glabāts: vārds, konta identifikators, saistītais spēlētājs, valoda un motīvs. Jūsu spēles un statistika ir līgas vēstures daļa.',
    download: 'Lejupielādēt manus datus (JSON)',
  },
  birthday: {
    title: 'Dzimšanas diena',
    date: 'Dzimšanas datums',
    wrong: 'Pilns datums no 1900. gada līdz šodienai',
    empty: 'Lai dzēstu datumu, atstājiet laukus tukšus.',
    show: 'Rādīt vietnē',
    needed: 'Lai rādītu datumu, norādiet to.',
    choices: {
      hidden: 'Nerādīt',
      day: 'Diena un mēnesis',
      age: 'Ar vecumu',
    },
    whoSees: {
      hidden:
        'Mēs nevienam neteiksim. Datumu redzat tikai jūs un organizatori, kuri uztur spēlētāju sarakstu.',
      day: 'Nedēļu pirms dzimšanas dienas sākumlapā parādās diena un mēnesis, un tos redz visi, kas atver vietni. Vecums un gads netiek rādīti.',
      age: 'Nedēļu pirms dzimšanas dienas sākumlapā parādās diena un tas, cik gadu jums paliks, un to redz visi, kas atver vietni.',
    },
  },
  claim: {
    waiting: {
      before: 'Jūsu pieteikums spēlētājam',
      after: 'gaida organizatoru atbildi.',
    },
    cancel: 'Atsaukt pieteikumu',
    approved: name =>
      `Pieteikums apstiprināts, pieslēdzieties vēlreiz. Jūsu spēlētājs: ${name}`,
    rejected: (name, reason) =>
      `Pieteikums spēlētājam ${name} noraidīts: ${reason}`,
    none: 'Konts nav saistīts ar spēlētāju. Ja spēlējat līgā, atrodiet savu spēlētāju un nospiediet „Šis ir mans spēlētājs”: organizatori pārbaudīs un sasaistīs kontu.',
    search: 'Jūsu spēlētājs: vārds, segvārds vai krekla numurs',
    found: 'Atrastie spēlētāji',
    nobody: 'Spēlētājs nav atrasts.',
    message: 'Ziņa organizatoriem (neobligāti)',
    send: 'Šis ir mans spēlētājs',
  },
  preferences: {
    title: 'Iestatījumi',
    lead: 'Kā jums atveras lapas jebkurā ierīcē. Pārslēgi pašās lapās darbojas kā iepriekš.',
    season: 'Sezona',
    seasons: {
      current: 'Pašreizējā sezona',
      last: 'Pēdējā atvērtā',
      career: 'Visas sezonas',
    },
    seasonHint:
      'Spēlēm nav saraksta par visām sezonām: tur atvērsies pašreizējā sezona.',
    view: 'Sarakstu skats',
    views: {
      page: 'Kā lapā',
      table: 'Tabula',
      cards: 'Kartītes',
    },
    values: 'Skaitļi statistikā',
    valueNames: {
      total: 'Kopā',
      game: 'Vidēji spēlē',
    },
    system: 'Punktu sistēma',
    systemHint:
      'Pirms S26/27 ir tikai vecā sistēma. Pārslēgs pie tabulas maina arī šo iestatījumu.',
    themeHint: 'Automātisks: kā jūsu ierīcē.',
    reset: 'Atjaunot noklusējumu',
  },
};
