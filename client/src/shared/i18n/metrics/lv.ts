import type { MetricKey } from '@shared/config/metric-catalog';
import type { MetricTexts } from './en';

const WHOLE_GAME =
  'Ja spēlētājs visu spēli aizvadījis vienā komandā, ņem visas spēles rezultātu.';

export const LV: Record<MetricKey, MetricTexts> = {
  points: {
    short: 'Punkti',
    name: 'Punkti',
    description:
      'No kā veidojas reitings: +1 par rezultatīvu piespēli (+2, ja vārti gūti ar galvu), +1 par vārtiem ar kāju vai no pendeles, +2 par vārtiem ar galvu; −1 par autogolu jaunajā sistēmā. Pendele un autogols pēc sitiena ar galvu skaitās divkārt.',
    example: 'Vārti ar galvu un rezultatīva piespēle: 2 + 1 = 3 punkti.',
    bySystem: {
      Ancient:
        'Vecā sistēma: tikai vārti un rezultatīvas piespēles; uzvara, neizšķirts un zaudējums neko nedod. Autogolus tajā neskaita.',
      Positional:
        'Jaunā sistēma: −1 par autogolu un pozīcijas bonuss par rezultātu: GK ±4, DEF ±3, MID ±2, FWD ±1, neizšķirts +0,5. No S26/27 sezonas katrs puslaiks dod pusi no savas pozīcijas bonusa.',
    },
  },
  plusMinus: {
    short: '+/−',
    name: 'Plus/mīnus',
    description: `Komandas vārti mīnus pretinieku vārti: cik liela bija uzvara vai zaudējums. ${WHOLE_GAME}`,
    example:
      'Uzvara ar 3:1 ir +2, uzvara ar 1:0 ir +1; iznākums abās spēlēs ir U.',
    bySystem: {
      Ancient:
        'Vecā sistēma: pēc visas spēles; ja spēlētājs mainīja komandu, viņa puslaikus saskaita, katru par to komandu, kurā viņš spēlēja.',
      Positional:
        'Jaunā sistēma: no S26/27 sezonas tikai nospēlētie puslaiki; ja spēlētājs mainīja komandu, viņa puslaikus saskaita.',
    },
  },
  balance: {
    short: 'Bilance',
    name: 'Bilance',
    description: `Iznākums skaitlī: uzvara +1, neizšķirts 0, zaudējums −1; vārtu starpība nav svarīga. ${WHOLE_GAME} Agrāk saucās LR.`,
    example: 'Gan uzvara ar 3:1, gan uzvara ar 1:0 dod +1.',
    bySystem: {
      Ancient:
        'Vecā sistēma: pēc spēles; spēlētājs, kurš mainīja komandu, saņem ±0,5 par katru savu puslaiku.',
      Positional:
        'Jaunā sistēma: spēlētājs, kurš mainīja komandu vai guva traumu, saņem ±0,5 par katru nospēlēto puslaiku; visa spēle vienā komandā ir ±1.',
    },
  },
  outcome: {
    short: 'Iznākums',
    name: 'Iznākums',
    description: `Ar ko spēle beidzās spēlētājam: U, N, Z vai trauma. ${WHOLE_GAME} Katra spēle skaitās aizvadīta.`,
    example: 'Sarkanie uzvarēja ar 3:1: U katram sarkano spēlētājam.',
    bySystem: {
      Ancient:
        'Vecā sistēma: viņa komandas rezultāts; trauma neko nemaina; ja spēlētājs mainīja komandu, skatās, vai viņa puslaiku bilance ir ar plusu vai mīnusu.',
      Positional:
        'Jaunā sistēma: ja spēlētājs guva traumu vai mainīja komandu, skatās nospēlētos puslaikus; ja nav pabeigts neviens puslaiks, iznākums ir trauma.',
    },
  },
  won: {
    short: 'U',
    name: 'Uzvara',
    description:
      'Spēlētāja komanda uzvarēja spēlē (vai, skaitot pa puslaikiem, viņš uzvarēja vairāk puslaikos, nekā zaudēja).',
    example: 'Sarkanie uzvarēja ar 3:1.',
  },
  draw: {
    short: 'N',
    name: 'Neizšķirts',
    description: 'Abām komandām vienāds vārtu skaits.',
    example: '2:2.',
  },
  lost: {
    short: 'Z',
    name: 'Zaudējums',
    description: 'Spēlētāja komanda zaudēja spēlē.',
    example: 'Sarkanie zaudēja ar 1:2.',
  },
  injury: {
    short: '✚',
    name: 'Trauma',
    description:
      'Tikai jaunajā sistēmā: spēlētājs guva traumu, nepabeidzis nevienu puslaiku. Spēlē viņš bija, bet pateikt, vai viņš uzvarēja, nevar.',
    example:
      'Trauma 1. puslaikā spēlē, kurā sarkanie zaudēja: trauma, nevis Z.',
  },
  record: {
    short: 'U · N · Z',
    name: 'Iznākumi',
    description: 'Cik spēļu ar katru iznākumu sezonā, pēc izvēlētās sistēmas.',
    example: '7 U · 2 N · 1 Z · 1 trauma.',
  },
  winRate: {
    short: 'Uzvaru %',
    name: 'Uzvaru procents',
    description:
      'Uzvaru daļa no visām aizvadītajām spēlēm, pēc izvēlētās sistēmas.',
    example: '7 uzvaras 10 spēlēs: 70%.',
  },
  form: {
    short: 'Forma',
    name: 'Forma',
    description:
      'Pēdējo piecu spēļu iznākumi, jaunākais ir labajā pusē; ✚ ir trauma.',
    example: 'UUNZ✚.',
  },
  streak: {
    short: 'Sērija',
    name: 'Sērija',
    description:
      'Visvairāk spēļu pēc kārtas ar vienu un to pašu iznākumu; trauma sēriju pārtrauc.',
    example: 'U U U N: 3 uzvaru sērija.',
  },
  captainRecord: {
    short: 'Kapteiņa uzv. %',
    name: 'Kapteiņa iznākumi',
    description:
      'Iznākumi spēlēs, kurās spēlētājs bija kapteinis, pēc izvēlētās sistēmas. Kapteinis komandu nemaina.',
    example: '6 uzvaras 8 spēlēs kā kapteinim: 75%.',
  },
  games: {
    short: 'Spēles',
    name: 'Aizvadītās spēles',
    description:
      'Publicētās spēles, kurās spēlētājs piedalījās; skaitās arī tad, ja viņš guva traumu vai mainīja komandu.',
    example: '12 sestdienas: 12.',
  },
  goals: {
    short: 'Vārti',
    name: 'Vārti',
    description: 'Vārti ar kāju, ar galvu un no pendeles; autogoli atsevišķi.',
    example: '2 ar kāju un 1 ar galvu: 3.',
  },
  footGoals: {
    short: 'Ar kāju',
    name: 'Vārti ar kāju',
    description: 'Parastie vārti: +1 punkts par katriem.',
    example: '3 vārti ar kāju: 3 punkti.',
  },
  headers: {
    short: 'Ar galvu',
    name: 'Vārti ar galvu',
    description:
      'Vārti ar galvu: +2 punkti par katriem un +2 par piespēli pirms tiem.',
    example: '2 vārti ar galvu: 4 punkti.',
  },
  penalties: {
    short: 'Pend.',
    name: 'Vārti no pendeles',
    description:
      'Vārti no pendeles: +1 punkts par katriem, tāpat kā par vārtiem ar kāju, +2, ja pārkāpums bija, spēlējot ar galvu. Pieraksta no S26/27 sezonas.',
    example: '2 vārti no pendeles: 2 punkti.',
  },
  assists: {
    short: 'Rez. piespēles',
    name: 'Rezultatīvas piespēles',
    description:
      'Piespēles, pēc kurām viņa komanda guva vārtus: +1 punkts, +2, ja vārti gūti ar galvu. Skaitās arī pēdējais pieskāriens pirms autogola un pārkāpums pret viņu pirms pendeles.',
    example: 'Centrējums vārtiem ar galvu: 1 rezultatīva piespēle, 2 punkti.',
  },
  ownGoals: {
    short: 'AG',
    name: 'Autogoli',
    description:
      'Savos vārtos raidītas bumbas: −1 punkts par katru, −2 pēc sitiena ar galvu. Pieraksta no S26/27 sezonas.',
    example: '1 autogols: −1.',
  },
  mvp: {
    short: 'MVP',
    name: 'MVP',
    description: 'Spēles labākais spēlētājs, viņu izvēlas organizators.',
    example: 'MVP 3 spēlēs: 3.',
  },
  medals: {
    short: 'Medaļas',
    name: 'MVP medaļas',
    description:
      'No S26/27 sezonas spēles MVP ir vieta: zelts, sudrabs, bronza.',
    example: '1 zelts, 2 sudrabi.',
  },
  firstGoal: {
    short: '1. vārti',
    name: 'Pirmie vārti',
    description:
      'Pirmie vārti spēlē, pēc vārtu secības; punktus pagaidām nedod.',
    example: 'Bija 0:0, kļuva 1:0: pirmie vārti.',
  },
  winningGoal: {
    short: 'Uzvaras vārti',
    name: 'Uzvaras vārti',
    description:
      'Vārti, pēc kuriem uzvarētājiem bija par vieniem vairāk, nekā pretinieki guva visā spēlē, pēc vārtu secības; neizšķirtā uzvaras vārtu nav; punktus pagaidām nedod.',
    example: '3:1: uzvarētāju otrie vārti (2:1).',
  },
  place: {
    short: '#',
    name: 'Vieta',
    description:
      'Vieta tabulā pēc izvēlētās sistēmas punktiem, ja punktu skaits ir vienāds, vieta ir kopīga; bultiņa rāda izmaiņu kopš iepriekšējās spēles.',
    example: '▲2: divas vietas augstāk.',
  },
  firstDraft: {
    short: '1. drafts',
    name: 'Pirmais drafts',
    description: 'Spēles, kurās viņa komanda spēlētājus izvēlējās pirmā.',
    example: '5 no 8 spēlēm ar pirmo draftu.',
  },
  secondDraft: {
    short: '2. drafts',
    name: 'Otrais drafts',
    description: 'Spēles, kurās viņa komanda spēlētājus izvēlējās otrā.',
    example: '3 no 8 spēlēm ar otro draftu.',
  },
  pointsPerGame: {
    short: 'Punkti spēlē',
    name: 'Punkti spēlē',
    description:
      'Vidēji spēlē: izvēlētās sistēmas punkti, dalīti ar aizvadīto spēļu skaitu.',
    example: '30 punkti 12 spēlēs: 2,5.',
  },
  strength: {
    short: 'Sezona',
    name: 'Spēks periodā',
    description:
      'Sagaidāmie punkti spēlē izvēlētajā sezonā vai spēlēs: (punkti + 5 · līgas vidējais) / (spēles + 5), spēle ar traumu skaitās kā puse. Jo mazāk spēļu, jo tuvāk līgas vidējam. Uz tās pašas formulas balstās spēles prognoze.',
    example: '20 punkti 10 spēlēs, līgas vidējais 1,5: (20 + 7,5) / 15 = 1,83.',
  },
  strengthCareer: {
    short: 'Karjera',
    name: 'Spēks karjerā',
    description:
      'Spēks visā karjerā. Spēles prognoze izmanto citu: iepriekšējo sezonu un šīs sezonas aizvadītās spēles.',
    example: '60 punkti 30 spēlēs, līgas vidējais 1,5: (60 + 7,5) / 35 = 1,93.',
  },
};
