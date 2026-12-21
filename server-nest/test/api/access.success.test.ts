// Every closed route works for the role it is meant for, on fresh records.
import { beforeAll, describe, expect, it } from 'vitest';

import { CLOSED, useMatrix } from '../helpers/access-matrix';
import { bearer, isSuccess, moderator } from '../helpers/fixtures';
import { TestApp } from '../helpers/test-app';

describe('API: access matrix, the role let in', () => {
  const m = useMatrix();
  const { target, send } = m;
  let t: TestApp;

  beforeAll(() => {
    t = m.t;
  });

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: success with a token',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization:
          c.as === 'moderator'
            ? moderator(t)
            : c.as === 'editor'
              ? `Bearer ${t.editorToken}`
              : bearer(t),
      });

      expect(isSuccess(res.status), `${c.name} answered ${res.status}`).toBe(
        true,
      );
    },
  );
});
