import { plural } from '@shared/i18n';
import type { NotificationTexts } from './en';

export const LV: NotificationTexts = {
  title: 'Paziņojumi',
  lead: 'Ko citi ir izdarījuši ar spēlēm, kuras jūs aizpildāt un pārbaudāt. Viena spēle – viena rinda: jaunumi to paceļ augšup.',
  foldersLabel: 'Mapes',
  folders: {
    all: 'Visi',
    waiting: 'Gaida mani',
    questions: 'Jautājumi',
    changes: 'Izmaiņas',
    published: 'Publicētās',
  },
  empty: {
    all: 'Tie parādīsies, kad kāds pārbaudīs, mainīs vai publicēs jūsu spēles.',
    waiting: 'Neviena spēle negaida jūsu apstiprinājumu.',
    questions:
      'Šeit parādīsies jautājumi par jūsu spēlēm un atbildes uz jūsu jautājumiem.',
    changes:
      'Šeit parādīsies izmaiņas jūsu spēlēs un spēlēs, par kurām balsojāt.',
    published:
      'Šeit parādīsies jūsu spēles, kad tās publicēs vai noņems no publicētajām.',
  },
  nothingHere: 'Šeit nekā nav',
  nothingYet: 'Paziņojumu vēl nav',
  kinds: {
    confirm: game => `${game}. spēle gaida jūsu apstiprinājumu`,
    returned: game => `${game}. spēle ir atgriezta jums ar labojumiem`,
    question: game => `${game}. spēle: jautājums vai komentārs jums`,
    reply: game => `${game}. spēle: atbilde uz jūsu jautājumu vai komentāru`,
    closed: game => `${game}. spēle: jūsu jautājums vai komentārs ir slēgts`,
    changed: game => `${game}. spēle ir mainīta`,
    'vote-lost': game => `${game}. spēle ir mainīta, jūsu balss ir atcelta`,
    published: game => `${game}. spēle ir publicēta`,
    revoked: game => `${game}. spēle vairs nav publicēta`,
  },
  times: count =>
    `${count} ${plural('lv', count, {
      zero: 'reižu',
      one: 'reizi',
      other: 'reizes',
    })}`,
  by: name => name,
  lastBy: name => `pēdējoreiz: ${name}`,
  unread: 'Nelasīts',
  unreadCount: count =>
    `${count} ${plural('lv', count, {
      zero: 'nelasītu',
      one: 'nelasīts',
      other: 'nelasīti',
    })}`,
  showNew: 'Rādīt jaunos',
  showMore: 'Rādīt vēl',
  readAll: 'Atzīmēt visus kā izlasītus',
  failed: 'Paziņojumi neielādējās',
  tryAgain: 'Mēģināt vēlreiz',
};
