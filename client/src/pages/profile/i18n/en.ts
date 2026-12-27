export const EN = {
  title: 'My profile',
  signedOut: 'You are not signed in',
  signedOutText: 'Sign in to see your profile.',
  signIn: 'Sign in',
  about: {
    title: 'About me',
    photo: 'My photo',
    googlePhoto: 'Use my Google photo',
    nicknameHint: 'Optional and unique in the league.',
    from: (service: string) => `From ${service}`,
    readOnly: '(read-only):',
  },
  surname: {
    label: 'My surname on the site',
    choices: { show: 'Show', hide: 'Hide' },
    seen: (name: string) =>
      `Everyone sees you as "${name}". The staff always sees the whole surname.`,
  },
  nickname: {
    label: 'My nickname on the site',
    choices: { show: 'Show', hide: 'Hide' },
    seen: (name: string) =>
      `The hint at your name says "${name}". The staff always sees the nickname.`,
  },
  player: {
    title: 'My player',
    linkedTo: 'Linked to the player',
    linked: 'Linked',
    open: 'Open my page',
    none: 'Not linked to a player. An admin links your account to your player.',
  },
  signInCard: {
    title: 'Sign-in',
    linked: (day: string) => `linked ${day}`,
    last: (day: string) => `last sign-in ${day}`,
    none: 'No account of a service is linked yet.',
    hint: 'The only way in cannot be disconnected. The address is seen only by the staff.',
  },
  leave: {
    title: 'Delete my account',
    admin:
      'An administrator passes the role on before leaving, so the league is never left without one.',
    text: 'Your name, address and Google account are removed and you are signed out. Games and statistics stay in the league history, your comments stay under "Former user".',
    deleting: 'Deleting…',
    yes: 'Yes, delete my account',
  },
  data: {
    title: 'My data',
    text: 'What is stored: name, account id, linked player, language and theme. Your games and statistics belong to the league history.',
    download: 'Download my data (JSON)',
  },
  birthday: {
    title: 'Birthday',
    date: 'Date of birth',
    wrong: 'The whole date, between 1900 and today',
    empty: 'Leave it empty to remove the date.',
    show: 'Show on the site',
    needed: 'Enter the date of birth to show it.',
    choices: {
      hidden: 'Hide',
      day: 'Day and month',
      age: 'With age',
    },
    whoSees: {
      hidden:
        'Nobody is told. Only you and the staff who keep the list of players see the date.',
      day: 'Everyone who opens the site sees the day and the month on the home page, from a week before. Your age and the year stay hidden.',
      age: 'Everyone who opens the site sees the day and how old you turn on the home page, from a week before.',
    },
  },
  claim: {
    waiting: {
      before: 'Your claim for',
      after: 'waits for the staff.',
    },
    cancel: 'Cancel claim',
    approved: (name: string) =>
      `You are linked to ${name}. Sign in again to see it.`,
    rejected: (name: string, reason: string) =>
      `Your claim for ${name} was turned down: ${reason}`,
    none: 'Not linked to a player. If you play in the league, find your player and say "This is me"; the staff checks and links your account.',
    search: 'Your player: name, nickname or shirt number',
    found: 'Players found',
    nobody: 'No player found.',
    message: 'Message to the staff (optional)',
    send: 'This is me',
  },
  preferences: {
    title: 'Preferences',
    lead: 'How the pages open for you, on every device. The switches on the pages still work as before.',
    season: 'Season',
    seasons: {
      current: 'Current season',
      last: 'Last opened',
      career: 'All time',
    },
    seasonHint:
      'Games has no all-time list: there it opens the current season.',
    view: 'View of lists',
    views: {
      page: 'As the page has it',
      table: 'Table',
      cards: 'Cards',
    },
    values: 'Numbers in Statistics',
    valueNames: {
      total: 'Total',
      game: 'Per game',
    },
    system: 'Scoring system',
    systemHint:
      'Seasons before S26/27 have only Ancient. The switch at a table changes this too.',
    themeHint: 'Auto: as your device has it.',
    reset: 'Reset to defaults',
  },
};

export type ProfileTexts = typeof EN;
