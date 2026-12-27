interface Named {
  surname?: string | null;
  surnameHidden?: boolean;
  nickname?: string | null;
  nicknameHidden?: boolean;
}

/** What the site does not show of a person (S10.168, S10.218), in words for a list; empty: nothing. */
export function hiddenNames(person: Named): string {
  const parts = [
    person.surnameHidden && person.surname?.trim() && 'surname',
    person.nicknameHidden && person.nickname?.trim() && 'nickname',
  ].filter(Boolean);
  const words = parts.join(' and ');
  return words && `${words[0].toUpperCase()}${words.slice(1)} hidden`;
}
