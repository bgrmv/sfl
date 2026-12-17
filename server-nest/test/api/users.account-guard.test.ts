import { ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { UsersService } from '../../src/entities/users/users.service';
import { bearer } from '../helpers/fixtures';
import {
  ADMIN_EMAIL,
  createTestApp,
  MODERATOR_EMAIL,
  TestApp,
} from '../helpers/test-app';

// ADR 0030, S8.28: what is done to an account is checked against the rank of
// its owner. A person who may edit accounts must not put the own Google
// address on the account of a higher person and sign in as him (OWASP A01).

describe('API: who may touch an account', () => {
  let t: TestApp;
  let adminId: string;
  let moderatorId: string;

  beforeAll(async () => {
    t = await createTestApp();
    adminId = String(
      (await t.model('User').findOne({ email: ADMIN_EMAIL }).lean())!._id,
    );
    moderatorId = String(
      (await t.model('User').findOne({ email: MODERATOR_EMAIL }).lean())!._id,
    );
  });
  afterAll(() => t.close());

  const update = (id: string, body: object) =>
    t
      .api()
      .patch(`/rest/users/${id}`)
      .set('Authorization', bearer(t))
      .send(body);
  const card = (name: string, email: string | null) => ({
    name,
    surname: '',
    nickname: null,
    email,
  });
  const emailOf = async (id: string) =>
    (await t.model('User').findById(new Types.UUID(id)).lean())?.email;

  it('nobody changes the own Google address: the admin would lock himself out', async () => {
    const res = await update(adminId, card('Admin', 'other@gmail.test'));

    expect(res.status).toBe(400);
    expect(await emailOf(adminId)).toBe(ADMIN_EMAIL);
  });

  it('the own name in the card is changed freely', async () => {
    const res = await update(adminId, card('Owner', ADMIN_EMAIL));

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Owner');
  });

  it('an admin changes the address of another admin', async () => {
    const role = await t.model('Role').findOne({ name: 'ADMIN' }).lean();
    const other = await t.model('User').create({
      name: 'Second',
      email: 'second.admin@gmail.test',
      roles: [role!._id],
    });

    const res = await update(
      String(other._id),
      card('Second', 'second.new@gmail.test'),
    );

    expect(res.status).toBe(200);
    expect(await emailOf(String(other._id))).toBe('second.new@gmail.test');
  });

  it('nobody unlinks the own Google', async () => {
    const res = await t
      .api()
      .delete(`/rest/users/${adminId}/google`)
      .set('Authorization', bearer(t));

    expect(res.status).toBe(400);
  });

  it('a lower person who may edit accounts cannot take over the account of an admin', async () => {
    // The route is open to ADMIN only today; the rule stands behind it for the
    // roles that will get the right (S8.25, S8.28)
    const users = t.app.get(UsersService);
    const actor = { id: moderatorId, roles: ['MODERATOR'] };

    await expect(
      users.updateAccount(adminId, card('Owner', 'attacker@gmail.test'), actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      users.block(adminId, 'takeover', actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(users.detachGoogle(adminId, actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(await emailOf(adminId)).toBe(ADMIN_EMAIL);
  });
});
