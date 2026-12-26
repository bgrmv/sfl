import { describe, expect, it } from 'vitest';
import { apiErrorSchema, toApiIssue } from './api-response.js';
import { ERROR_REASONS } from './error-reasons.js';
import {
  accessRequestInputSchema,
  commentInputSchema,
  profileInputSchema,
  registrationInputSchema,
} from './schemas.js';

type Schema = {
  safeParse(value: unknown): {
    error?: { issues: Parameters<typeof toApiIssue>[0][] };
  };
};
const rules = (schema: Schema, value: unknown) =>
  (schema.safeParse(value).error?.issues ?? [])
    .map(toApiIssue)
    .map(({ path, rule, limit }) => [path, rule, ...(limit ? [limit] : [])]);

describe('the rule of a wrong field (S10.206)', () => {
  it('names what the forms of a visitor can break', () => {
    expect(
      rules(registrationInputSchema, {
        name: ' ',
        surname: 'x'.repeat(61),
        consent: false,
      }),
    ).toEqual([
      ['name', 'required'],
      ['surname', 'too_long', 60],
      ['consent', 'other'],
    ]);
    expect(
      rules(profileInputSchema, { name: 'A', surname: '', nickname: 'x' }),
    ).toEqual([['nickname', 'too_short', 2]]);
    expect(
      rules(accessRequestInputSchema, {
        name: 'A',
        surname: 'B',
        email: 'nobody',
      }),
    ).toEqual([['email', 'email']]);
    expect(
      rules(commentInputSchema, { gameId: '0'.repeat(24), text: '' }),
    ).toEqual([['text', 'too_short', 2]]);
  });

  it('keeps the dotted path and the English message', () => {
    expect(
      toApiIssue({ path: ['statistics', 2, 'x'], message: 'Bad' }),
    ).toEqual({ path: 'statistics.2.x', message: 'Bad', rule: 'other' });
  });

  it('the answer of the API may carry a reason of the list only', () => {
    const error = { status: 404, code: 'NOT_FOUND', message: 'No' };
    expect(
      apiErrorSchema.safeParse({ ...error, reason: 'TAG_NOT_FOUND' }).success,
    ).toBe(true);
    expect(apiErrorSchema.safeParse({ ...error, reason: 'X' }).success).toBe(
      false,
    );
    expect(Object.keys(ERROR_REASONS)).toContain('TAG_NOT_FOUND');
  });
});
