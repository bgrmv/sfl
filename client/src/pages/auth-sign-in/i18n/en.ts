export const EN = {
  newHere:
    'New here? Continue with Google: you will create an account in one step.',
  sent: (address: string) =>
    `Thank you. When the administrator lets you in, sign in with Google under ${address}.`,
  open: 'No access yet? Request it',
  title: 'Request access',
  nickname: 'Nickname (if you have one)',
  address: 'Your Google address',
  addressHint: 'Seen only by the staff. You will sign in with Google under it.',
  sending: 'Sending…',
  send: 'Send the request',
};

export type AccessTexts = typeof EN;
