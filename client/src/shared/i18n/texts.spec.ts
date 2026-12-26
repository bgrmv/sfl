import { afterEach, describe, expect, it } from 'vitest';
import { showLanguage } from './language';
import { defineTexts, loadTexts } from './texts';

describe('loadTexts', () => {
  afterEach(() => showLanguage('en'));

  it('waits for the texts of a page that arrives while the language is loading', async () => {
    let arrive: (texts: { hello: string }) => void = () => undefined;
    const slow = new Promise<{ hello: string }>(done => (arrive = done));
    defineTexts({ hello: 'Hello' }, { lv: () => slow, ru: () => slow });

    const loading = loadTexts('ru');
    const page = defineTexts(
      { title: 'Notifications' },
      {
        lv: () => Promise.resolve({ title: 'Paziņojumi' }),
        ru: () => Promise.resolve({ title: 'Уведомления' }),
      },
    );
    arrive({ hello: 'Привет' });
    await loading;
    showLanguage('ru');

    expect(page().title).toBe('Уведомления');
  });
});
