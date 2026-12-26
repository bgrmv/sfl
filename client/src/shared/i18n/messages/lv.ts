import { numberText, plural } from '../words';
import type { MessageTexts } from './en';

const OFFLINE =
  'Nav savienojuma ar serveri. Pārbaudiet internetu un mēģiniet vēlreiz.';
const SERVER = 'Servera kļūda. Mēģiniet vēlāk.';

/** After "vismaz" and "ne vairāk kā": 1 rakstzīme, 2 rakstzīmes, 11 rakstzīmju. */
const letters = (count: number) =>
  `${numberText(count)} ${plural('lv', count, {
    zero: 'rakstzīmju',
    one: 'rakstzīme',
    other: 'rakstzīmes',
  })}`;

export const LV: MessageTexts = {
  close: 'Aizvērt',
  copied: 'Nokopēts',
  idCopied: 'ID nokopēts',
  offline: OFFLINE,
  server: SERVER,
  sessionExpired: 'Sesija ir beigusies. Pieslēdzieties vēlreiz.',
  broken: 'Kaut kas nogāja greizi. Ja tas atkārtojas, pārlādējiet lapu.',
  moreIssues: count => `…un vēl ${count}`,
  codes: {
    BAD_REQUEST: 'Neizdevās. Pārbaudiet ievadīto un mēģiniet vēlreiz.',
    VALIDATION_FAILED: 'Pārbaudiet ievadīto un mēģiniet vēlreiz.',
    UNAUTHORIZED: 'Lai to izdarītu, pieslēdzieties.',
    FORBIDDEN: 'Jums nav piekļuves.',
    NOT_FOUND: 'Šeit nekā nav: ieraksts ir dzēsts vai adrese nav pareiza.',
    CONFLICT: 'Dati ir mainījušies. Pārlādējiet lapu un mēģiniet vēlreiz.',
    TOO_MANY_REQUESTS: 'Pārāk daudz mēģinājumu. Mēģiniet vēlāk.',
    INTERNAL_ERROR: SERVER,
    NETWORK_ERROR: OFFLINE,
  },
  reasons: {
    ACCOUNT_BLOCKED: 'Konts ir bloķēts',
    ACCOUNT_CLOSED: 'Konts ir slēgts',
    ADMIN_LEAVES:
      'Administrators nevar dzēst savu kontu: vispirms nododiet lomu citam',
    ALREADY_EXISTS: 'Šāds ieraksts jau ir',
    CALENDAR_CLOSED: 'Spēļu kalendārs ir slēgts',
    CLAIM_DECIDED: 'Par šo pieteikumu jau ir pieņemts lēmums',
    CLAIM_NOT_FOUND: 'Pieteikums nav atrasts',
    CLAIM_WAITING: 'Jūsu pieteikums jau gaida atbildi',
    COMMENT_NOT_FOUND: 'Komentārs nav atrasts',
    GAME_NOT_FOUND: 'Spēle nav atrasta',
    GOOGLE_NO_PHOTO: 'Google kontā nav fotoattēla',
    GOOGLE_PHOTO_BROKEN: 'Neizdevās nolasīt Google fotoattēlu',
    GOOGLE_SILENT: 'Google neatbild, mēģiniet vēlāk',
    INVALID_ID: 'Nepareiza adrese',
    INVALID_SEASON: 'Šādas sezonas nav',
    LINKED_TO_PLAYER: 'Jūsu konts jau ir saistīts ar spēlētāju',
    NO_GAME_AHEAD: 'Nākamās spēles pagaidām nav',
    NOTIFICATION_NOT_FOUND: 'Paziņojums nav atrasts',
    PHOTO_DAMAGED: 'Fotoattēls ir bojāts, to neizdevās nolasīt',
    PHOTO_FORMAT:
      'Der tikai JPEG, PNG un WebP fotoattēli. iPhone fotoattēlu (HEIC) vispirms saglabājiet kā JPEG',
    PHOTO_NOT_FOUND: 'Fotoattēls nav atrasts',
    PHOTO_REQUIRED: 'Izvēlieties fotoattēlu',
    PHOTO_TOO_LARGE: 'Fotoattēls ir pārāk liels: ne vairāk kā 50 megapikseļu',
    PLAYER_CLOSED: 'Šī spēlētāja konts ir slēgts',
    PLAYER_NOT_FOUND: 'Spēlētājs nav atrasts',
    PLAYER_TAKEN: 'Šim spēlētājam jau ir konts',
    TAG_NOT_FOUND: 'Tags nav atrasts',
    USER_NOT_FOUND: 'Lietotājs nav atrasts',
  },
  fields: {
    name: 'Vārds',
    surname: 'Uzvārds',
    nickname: 'Segvārds',
    email: 'E-pasts',
    text: 'Teksts',
    message: 'Ziņa',
  },
  rules: {
    required: () => 'aizpildiet šo lauku',
    too_short: limit => `vismaz ${letters(limit)}`,
    too_long: limit => `ne vairāk kā ${letters(limit)}`,
    email: () => 'ievadiet pareizu adresi',
    other: () => 'pārbaudiet ievadīto',
  },
  whole: {
    consent: 'Lai turpinātu, piekrītiet privātuma politikai',
    birthDate: 'Dzimšanas datumam jābūt no 1900. gada līdz šodienai',
  },
};
