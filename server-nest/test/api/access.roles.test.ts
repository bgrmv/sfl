// A plain USER is turned away where the route is not for any role; the threshold role is let in.
import { beforeAll, describe, expect, it } from 'vitest';

import { CLOSED, useMatrix } from '../helpers/access-matrix';
import { isSuccess } from '../helpers/fixtures';
import { TestApp } from '../helpers/test-app';

describe('API: access matrix, a plain USER and the threshold role', () => {
  const m = useMatrix();
  const { target, sharedTarget, send, tokenOf } = m;
  let t: TestApp;

  beforeAll(() => {
    t = m.t;
  });

  it.each(CLOSED.map(c => [c.name, c] as const))(
    '%s: a plain USER gets 403 (2xx where any role is allowed)',
    async (_name, c) => {
      // Where a USER is let in, the route works on the records: they must be fresh
      const passes = c.anyRole || c.userStatus;
      const tg = passes
        ? await target(c.published, c.deleted)
        : await sharedTarget(c);
      // DELETE /me and the like end the sessions of the person: a token of now
      const res = await send(c, tg, {
        Authorization: `Bearer ${await t.renew(t.userToken)}`,
      });

      expect(
        c.userStatus
          ? res.status === c.userStatus
          : c.anyRole
            ? isSuccess(res.status)
            : res.status === 403,
        `${c.name} answered ${res.status}`,
      ).toBe(true);
    },
  );

  it.each(CLOSED.filter(c => c.min).map(c => [c.name, c] as const))(
    '%s: the threshold role is let in',
    async (_name, c) => {
      const res = await send(c, await target(c.published, c.deleted), {
        Authorization: `Bearer ${tokenOf(c.min!)}`,
      });

      // Past the role check: the rules of the game (the lease, two confirmations) may still say 409
      expect([401, 403]).not.toContain(res.status);
    },
  );
});
