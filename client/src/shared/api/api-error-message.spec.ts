import type { ApiError } from '@sfl/schemas';
import { loadTexts, type Language } from '@shared/i18n';
import { showLanguage } from '@shared/i18n/language';
import { afterEach, describe, expect, it } from 'vitest';

import { apiErrorMessage, formIssueText } from './api-error-message';

const error = (overrides: Partial<ApiError> = {}): ApiError => ({
  status: 400,
  code: 'BAD_REQUEST',
  message: 'Bad request',
  ...overrides,
});

describe('apiErrorMessage', () => {
  it('lists validation issues with their paths', () => {
    const text = apiErrorMessage(
      error({
        code: 'VALIDATION_FAILED',
        issues: [
          { path: 'statistics.2.position', message: 'Position required' },
          { path: '', message: 'One captain per team' },
        ],
      }),
    );
    expect(text).toBe(
      'statistics.2.position: Position required\nOne captain per team',
    );
  });

  it('cuts a long list of issues', () => {
    const issues = Array.from({ length: 8 }, (_, i) => ({
      path: String(i),
      message: 'bad',
    }));
    const text = apiErrorMessage(error({ issues }));
    expect(text.split('\n')).toHaveLength(6);
    expect(text).toContain('…and 3 more');
  });

  it('uses the message of the server', () => {
    expect(
      apiErrorMessage(
        error({ status: 404, code: 'NOT_FOUND', message: 'Game not found' }),
      ),
    ).toBe('Game not found');
  });

  it('says more than the name of an HTTP status', () => {
    expect(
      apiErrorMessage(
        error({
          status: 403,
          code: 'FORBIDDEN',
          message: 'Forbidden resource',
        }),
      ),
    ).toBe('You have no access to this.');
  });

  it('hides the text of a server error', () => {
    expect(
      apiErrorMessage(error({ status: 500, code: 'INTERNAL_ERROR' })),
    ).toBe('Server error. Try again later.');
  });
});

describe('apiErrorMessage in the language of the page (S10.206)', () => {
  const speak = async (to: Language) => {
    await loadTexts(to);
    showLanguage(to);
  };
  const missing = error({
    status: 404,
    code: 'NOT_FOUND',
    message: 'Player is not found',
    reason: 'PLAYER_NOT_FOUND',
  });
  const wrong = (issues: ApiError['issues']) =>
    error({ code: 'VALIDATION_FAILED', issues });
  afterEach(() => {
    showLanguage('en');
    history.replaceState(null, '', '/');
  });

  it('says the reason in three languages', async () => {
    expect(apiErrorMessage(missing)).toBe('Player is not found');
    await speak('ru');
    expect(apiErrorMessage(missing)).toBe('Игрок не найден');
    await speak('lv');
    expect(apiErrorMessage(missing)).toBe('Spēlētājs nav atrasts');
  });

  it('an unknown reason is a general phrase, never the English message', async () => {
    await speak('ru');
    const general = 'Здесь ничего нет: запись удалили или адрес неверный.';
    for (const reason of [undefined, 'OF_A_NEWER_SERVER', 'toString'])
      expect(
        apiErrorMessage({ ...missing, reason } as unknown as ApiError),
      ).toBe(general);
    expect(
      apiErrorMessage({ ...missing, code: 'NEW' } as unknown as ApiError),
    ).toBe('Игрок не найден');
  });

  it('a field is named, and its rule says what to do', async () => {
    await speak('ru');
    expect(
      apiErrorMessage(
        wrong([
          { path: 'nickname', message: 'x', rule: 'too_short', limit: 2 },
          { path: 'name', message: 'x', rule: 'required' },
          { path: 'consent', message: 'x', rule: 'other' },
        ]),
      ),
    ).toBe(
      'Ник: не меньше 2 символов\nИмя: заполните это поле\nЧтобы продолжить, согласитесь с политикой конфиденциальности',
    );
  });

  it('a field without a name in the site is told in general', async () => {
    await speak('lv');
    expect(
      apiErrorMessage(wrong([{ path: 'statistics.2.x', message: 'Bad' }])),
    ).toBe('Pārbaudiet ievadīto un mēģiniet vēlreiz.');
  });

  it('the admin area stays in English', async () => {
    await speak('ru');
    history.replaceState(null, '', '/admin/users');
    expect(apiErrorMessage(missing)).toBe('Player is not found');
  });

  it('a form says its own mistakes the same way', async () => {
    const issue = {
      path: ['surname'],
      message: 'Surname is required',
      code: 'too_small',
      origin: 'string',
      minimum: 1,
    };
    expect(formIssueText(issue)).toBe('Surname is required');
    await speak('lv');
    expect(formIssueText(issue)).toBe('Uzvārds: aizpildiet šo lauku');
    expect(formIssueText(undefined)).toBe(
      'Pārbaudiet ievadīto un mēģiniet vēlreiz.',
    );
  });
});
