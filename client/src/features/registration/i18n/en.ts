export const EN = {
  title: 'Create your account',
  google: 'Google account:',
  whoSees:
    'Your name and surname are shown on the site, for example next to your comments. You can hide the surname in your profile: then only its first letter is shown.',
  suggests: (name: string) => `Google suggests: ${name}`,
  use: 'Use it',
  agree: 'I agree to the',
  policy: 'privacy policy',
  creating: 'Creating…',
  create: 'Create account',
  nothing: 'Nothing to finish here',
  expired:
    'The registration has expired or was already used. Start again with Google.',
  closed: 'Registration is closed. Ask the administrator for access.',
  page: {
    title: 'Welcome to the league',
    lead: 'One step left: tell us who you are.',
  },
};

export type RegistrationTexts = typeof EN;
