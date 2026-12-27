import { loadTexts } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { afterEach, expect, it } from 'vitest';
import { authorText } from './author-text';

afterEach(() => showLanguage('en'));

it('a deleted account is named in the language of the page, a person as they are (S10.205)', async () => {
  expect(authorText('Former user')).toBe('Former user');
  showLanguage('ru');
  await loadTexts('ru');
  expect(authorText('Former user')).toBe('Бывший участник');
  expect(authorText('Ivo P.')).toBe('Ivo P.');
});
